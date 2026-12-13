import type { BuiltInFunction, FormulaEngineService } from 'ngx-exp-parser';
import { createLegacyFormulaFunctions } from '../session/legacy-formula-functions';
import { cleanUpLegacyFormula, normalizeVoteFormulaSource } from '../session/legacy-formula-normalizer';
import { ExpressionTargetsEnum } from '@service-proxies/models';
import type {
  DefinitionDiagnostic,
  SurveyDefinitionCompilation,
  SurveyExpressionDefinition,
  SurveyGlobalVariableDefinition,
} from './definition.types';

export interface CompiledExpression {
  readonly id: string;
  readonly formulaId?: string;
  readonly expressionText: string;
  /** Strict-normalized source actually passed to the runtime evaluator. */
  readonly evaluationExpressionText?: string;
  readonly isDynamicFilterTemplate?: boolean;
  readonly actionType: SurveyExpressionDefinition['actionType'];
  readonly targetType: SurveyExpressionDefinition['targetType'];
  readonly targetKey?: string | null;
  readonly formQuestionUniqueId?: string | null;
  readonly formExpressionType: SurveyExpressionDefinition['formExpressionType'];
  readonly isActive: boolean;
  readonly isCompiled: boolean;
  readonly isVolatile: boolean;
  readonly isValid: boolean;
  readonly dependencies: readonly string[];
}

export interface CompiledGlobalVariable {
  readonly id: string;
  readonly sourceId?: string;
  readonly uniqueIdPerForm?: string;
  readonly formQuestionUniqueId?: string;
  readonly formulaId?: string;
  readonly title: string;
  readonly expression: string;
  /** Strict-normalized source actually passed to the runtime evaluator. */
  readonly evaluationExpression?: string;
  readonly type: SurveyGlobalVariableDefinition['type'];
  readonly isActive: boolean;
  readonly isCompiled: boolean;
  readonly isVolatile: boolean;
  readonly isValid: boolean;
  readonly dependencies: readonly string[];
}

export interface SurveyExpressionCompilation {
  readonly surveyId: string;
  readonly expressions: readonly CompiledExpression[];
  readonly globalVariables: readonly CompiledGlobalVariable[];
  readonly diagnostics: readonly DefinitionDiagnostic[];
  readonly isValid: boolean;
}

export type FormulaRegistrar = Pick<FormulaEngineService, 'registerFormula'> &
  Partial<Pick<FormulaEngineService, 'registerFunction'>>;

const legacyFunctionEngines = new WeakSet<object>();

/** Register archived custom functions before the parser compiles expressions. */
export function registerLegacyFormulaFunctions(engine: FormulaRegistrar): void {
  if (!engine.registerFunction || legacyFunctionEngines.has(engine)) return;

  const functions = createLegacyFormulaFunctions();
  const register = engine.registerFunction.bind(engine);
  register('random', ((args) => functions.random(args[0], args[1])) as BuiltInFunction);
  register('endsWith', ((args) => functions.endsWith(args[0], args[1])) as BuiltInFunction, { pure: true });
  register('startsWith', ((args) => functions.startsWith(args[0], args[1])) as BuiltInFunction, { pure: true });
  register('contains', ((args) => functions.contains(args[0], args[1])) as BuiltInFunction, { pure: true });
  register('avgWeakData', ((args) => functions.avgWeakData(
    args[0] as number,
    ...(args.slice(1) as number[]),
  )) as BuiltInFunction, { pure: true });

  legacyFunctionEngines.add(engine);
}

/**
 * Parses each expression once through ngx-exp-parser and captures its dependency
 * metadata. The caller supplies the formula-engine instance so its registry scope
 * remains an explicit runtime decision.
 *
 * This stage registers formulas but never evaluates them or executes actions.
 */
export function compileSurveyExpressions(
  input: SurveyDefinitionCompilation,
  engine: FormulaRegistrar,
): SurveyExpressionCompilation {
  const diagnostics: DefinitionDiagnostic[] = [...input.diagnostics];

  if (!input.isValid) {
    return freezeCompilation({
      surveyId: input.definition.id,
      expressions: [],
      globalVariables: [],
      diagnostics,
      isValid: false,
    });
  }

  registerLegacyFormulaFunctions(engine);

  const expressions = input.definition.expressions.map((source, index) =>
    compileExpression(source, index, input.definition.id, engine, diagnostics),
  );

  const globalVariables = input.definition.globalVariables.map((source, index) =>
    compileGlobalVariable(source, index, input.definition.id, engine, diagnostics),
  );

  return freezeCompilation({
    surveyId: input.definition.id,
    expressions,
    globalVariables,
    diagnostics,
    isValid: !diagnostics.some((item) => item.severity === 'error'),
  });
}

function compileExpression(
  source: SurveyExpressionDefinition,
  index: number,
  surveyId: string,
  engine: FormulaRegistrar,
  diagnostics: DefinitionDiagnostic[],
): CompiledExpression {
  const path = 'formExpressions[' + index + ']';
  const formulaId = surveyId + '::expression::' + source.id;
  const isDynamicFilterTemplate = source.targetType === ExpressionTargetsEnum.FilterDynamicAnswer;
  const result = isDynamicFilterTemplate
    ? compileDynamicFilterTemplate(source.expressionText, source.isActive, formulaId, path, diagnostics)
    : compileFormula(
      source.expressionText,
      source.isActive,
      formulaId,
      path,
      engine,
      diagnostics,
    );

  return {
    id: source.id,
    formulaId: result.formulaId,
    expressionText: source.expressionText,
    evaluationExpressionText: result.evaluationExpressionText,
    isDynamicFilterTemplate,
    actionType: source.actionType,
    targetType: source.targetType,
    targetKey: source.targetKey,
    formQuestionUniqueId: source.formQuestionUniqueId,
    formExpressionType: source.formExpressionType,
    isActive: source.isActive,
    isCompiled: result.isCompiled,
    isVolatile: result.isVolatile,
    isValid: result.isValid,
    dependencies: result.dependencies,
  };
}


/**
 * Dynamic-answer filters are legacy text templates, not executable boolean
 * expressions. Parse only their explicit legacy references; never register them
 * with the formula parser.
 */
function compileDynamicFilterTemplate(
  expression: string,
  isActive: boolean,
  formulaId: string,
  path: string,
  diagnostics: DefinitionDiagnostic[],
): {
  formulaId?: string;
  evaluationExpressionText?: string;
  isCompiled: boolean;
  isVolatile: boolean;
  isValid: boolean;
  dependencies: readonly string[];
} {
  if (!expression.trim()) {
    if (isActive) diagnostics.push({
      code: 'DYNAMIC_FILTER_TEMPLATE_EMPTY',
      severity: 'error',
      path,
      message: 'An active dynamic-answer filter must contain template text.',
    });
    return { isCompiled: false, isVolatile: false, isValid: !isActive, dependencies: [] };
  }

  const evaluationExpressionText = cleanUpLegacyFormula(expression).trim();
  const dependencies = [...new Set(evaluationExpressionText.match(/@[A-Za-z0-9_.-]+|\[%[^\]]+%\]|\{\{[^}]+\}\}/g) ?? [])];
  return {
    formulaId,
    evaluationExpressionText,
    isCompiled: true,
    isVolatile: false,
    isValid: true,
    dependencies,
  };
}

function compileGlobalVariable(
  source: SurveyGlobalVariableDefinition,
  index: number,
  surveyId: string,
  engine: FormulaRegistrar,
  diagnostics: DefinitionDiagnostic[],
): CompiledGlobalVariable {
  const path = 'formGlobalVariables[' + index + ']';
  const formulaId = surveyId + '::global-variable::' + source.id;
  // LogicService.initializeGlobalVariables deliberately omits these
  // generated placeholders; they are populated through question initial-value
  // handling and must not become executable global-variable formulas.
  const isGeneratedDynamicAnswerInitialValue =
    source.title.includes('system_initialvalue_dynamicanswer_');
  const result = isGeneratedDynamicAnswerInitialValue
    ? {
        formulaId: undefined,
        evaluationExpressionText: undefined,
        isCompiled: false,
        isVolatile: false,
        isValid: true,
        dependencies: [] as readonly string[],
      }
    : compileFormula(
        source.expression,
        source.isActive,
        formulaId,
        path,
        engine,
        diagnostics,
      );

  return {
    id: source.id,
    sourceId: source.sourceId,
    uniqueIdPerForm: source.uniqueIdPerForm,
    formQuestionUniqueId: source.formQuestionUniqueId,
    formulaId: result.formulaId,
    title: source.title,
    expression: source.expression,
    evaluationExpression: result.evaluationExpressionText,
    type: source.type,
    isActive: source.isActive && !isGeneratedDynamicAnswerInitialValue,
    isCompiled: result.isCompiled,
    isVolatile: result.isVolatile,
    isValid: result.isValid,
    dependencies: result.dependencies,
  };
}

function compileFormula(
  expression: string,
  isActive: boolean,
  formulaId: string,
  path: string,
  engine: FormulaRegistrar,
  diagnostics: DefinitionDiagnostic[],
): {
  formulaId?: string;
  evaluationExpressionText?: string;
  isCompiled: boolean;
  isVolatile: boolean;
  isValid: boolean;
  dependencies: readonly string[];
} {
  if (!expression.trim()) {
    if (isActive) {
      diagnostics.push({
        code: 'EXPRESSION_SOURCE_EMPTY',
        severity: 'error',
        path,
        message: 'An active expression must contain source text.',
      });
    }

    return {
      isCompiled: false,
      isVolatile: false,
      isValid: !isActive,
      dependencies: [],
    };
  }

  // Normalize archived equality syntax at the compiler boundary. The runtime
  // never enables loose equality, even when old definitions still contain ==.
  // The archived app first ran cleanUpFormula for both expressions and global
  // variables, then split the resulting text into space-delimited token aliases.
  // Preserve that source transformation before enforcing Vote's strict equality.
  const evaluationExpressionText = normalizeVoteFormulaSource(cleanUpLegacyFormula(expression).trim());
  const formula = engine.registerFormula(formulaId, evaluationExpressionText);
  if (!formula.isValid) {
    diagnostics.push({
      code: 'EXPRESSION_PARSE_FAILED',
      severity: isActive ? 'error' : 'warning',
      path,
      message: formula.error ?? 'The expression parser rejected this expression.',
    });
  }

  return {
    formulaId,
    evaluationExpressionText,
    isCompiled: formula.isValid,
    isVolatile: formula.isVolatile === true,
    isValid: formula.isValid,
    dependencies: [...formula.dependencies],
  };
}

function freezeCompilation(
  value: SurveyExpressionCompilation,
): SurveyExpressionCompilation {
  for (const expression of value.expressions) {
    Object.freeze(expression.dependencies);
    Object.freeze(expression);
  }
  for (const variable of value.globalVariables) {
    Object.freeze(variable.dependencies);
    Object.freeze(variable);
  }
  Object.freeze(value.expressions);
  Object.freeze(value.globalVariables);
  Object.freeze(value.diagnostics);
  return Object.freeze(value);
}
