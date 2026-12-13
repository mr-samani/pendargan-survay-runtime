/**
 * Source-aligned port of PREVIUOS_SOURCE/app/vote/helpers/formula.helper.ts.
 *
 * This is preprocessing only. It never evaluates or executes formula text.
 * Keep the legacy transformations isolated until parser differential fixtures
 * prove the complete production pipeline equivalent.
 */
export function sanitizeLegacyFormula(oldFormula: string): string {
  let formula = oldFormula;
  formula = formula.replace(new RegExp('"', 'g'), "'");
  formula = formula.replace(new RegExp("var (?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ');
  formula = formula.replace(new RegExp("for(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ');
  formula = formula.replace(new RegExp("while(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ');
  formula = formula.replace(new RegExp("let (?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ');
  formula = formula.replace(new RegExp("function(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ');
  formula = formula.replace(new RegExp("ajax(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ');
  formula = formula.replace(new RegExp("[;](?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ');
  formula = formula.replace(new RegExp("eval(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ');
  formula = formula.replace(new RegExp("window(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ');
  formula = formula.replace(new RegExp("document(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ');
  formula = formula.replace(new RegExp("jQuery(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ');
  formula = formula.replace(new RegExp("\\$(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ');
  formula = formula.replace(new RegExp("alert(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ');
  formula = formula.replace(new RegExp("this(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ');
  formula = formula.replace(new RegExp("console(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ');
  formula = formula.replace(new RegExp("\\((?!(([^']*'){2})*[^']*$)", 'g'), ' ');
  formula = formula.replace(new RegExp("\\)(?!(([^']*'){2})*[^']*$)", 'g'), ' ');
  return formula;
}

export function cleanUpLegacyFormula(source: string): string {
  let formula = sanitizeLegacyFormula(source);
  formula = ' ' + formula + ' ';
  formula = formula.replace(new RegExp("\\)(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ) ');
  formula = formula.replace(new RegExp("\\((?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ( ');
  formula = formula.replace(new RegExp('([=@%#])(?=\\1)', 'g'), '');
  formula = formula.replace(new RegExp(">>>(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' >> ');
  formula = formula.replace(new RegExp("(&&)(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' && ');
  formula = formula.replace(new RegExp("([\\|][\\|])(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' || ');
  formula = formula.replace(
    new RegExp("([^>*])(>)([^>]*)(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'),
    '$1' + ' > ' + '$3',
  );
  formula = formula.replace(
    new RegExp("([^<*])(<)([^<]*)(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'),
    '$1' + ' < ' + '$3',
  );
  formula = formula.replace(new RegExp("<<(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' << ');
  formula = formula.replace(new RegExp(">>(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' >> ');
  formula = formula.replace(new RegExp("\\^(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ^ ');
  formula = formula.replace(new RegExp("~(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ~ ');
  formula = formula.replace(new RegExp(":(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' : ');
  formula = formula.replace(new RegExp("\\?(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ? ');
  formula = formula.replace(new RegExp("[\\[](?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' [ ');
  formula = formula.replace(new RegExp("[\\]](?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ] ');
  formula = formula.replace(new RegExp("=(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' = ');
  formula = formula.replace(new RegExp("%(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' % ');
  formula = formula.replace(new RegExp("!(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' ! ');
  formula = formula.replace(new RegExp("\\+(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' + ');
  formula = formula.replace(new RegExp("#(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' #');
  formula = formula.replace(new RegExp("[ ]+(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), '  ');
  formula = formula.replace(new RegExp(" = (?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' == ');
  formula = formula.replace(new RegExp(" <  == (?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' <= ');
  formula = formula.replace(new RegExp(" >  == (?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' >= ');
  formula = formula.replace(new RegExp(" !  == (?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' != ');
  formula = formula.replace(new RegExp(" <  < (?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' << ');
  formula = formula.replace(new RegExp(" >  > (?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' >> ');
  formula = formula.replace(new RegExp(" \\|  \\| (?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' || ');
  formula = formula.replace(new RegExp(" &  & (?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' && ');
  formula = formula.replace(new RegExp(" \\[  % (?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), ' [%');
  formula = formula.replace(new RegExp(" %  \\] (?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), '%] ');
  formula = formula.replace(new RegExp('[ ]+', 'g'), ' ');
  formula = formula.replace(new RegExp("(\\[%\\s*)(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), '[%');
  formula = formula.replace(new RegExp("(\\s*%\\])(?!(?=[^']*'[^']*(?:'[^']*'[^']*)*$))", 'g'), '%]');
  formula = formula.replace(new RegExp("'", 'g'), '"');
  return ' ' + formula + ' ';
}


/**
 * Vote's compatibility boundary intentionally uses strict equality. Older
 * definitions commonly contain == / != (and occasionally a single =); convert
 * only operator tokens, never text inside string literals. Relational operators
 * (<= and >=) and already-strict operators remain unchanged.
 */
export function normalizeVoteStrictEquality(source: string): string {
  let result = '';
  let quote: "'" | '"' | null = null;
  let index = 0;

  while (index < source.length) {
    const character = source[index];

    if (quote) {
      result += character;
      if (character === String.fromCharCode(92)) {
        const next = source[index + 1];
        if (next !== undefined) {
          result += next;
          index += 2;
          continue;
        }
      } else if (character === quote) {
        quote = null;
      }
      index++;
      continue;
    }

    if (character === "'" || character === '"') {
      quote = character;
      result += character;
      index++;
      continue;
    }

    if (character === '=') {
      if (source[index - 1] === '<' || source[index - 1] === '>') {
        result += character;
        index++;
      } else if (source[index + 1] === '=') {
        result += '===';
        index += source[index + 2] === '=' ? 3 : 2;
      } else {
        result += '===';
        index++;
      }
      continue;
    }

    if (character === '!' && source[index + 1] === '=') {
      result += '!==';
      index += source[index + 2] === '=' ? 3 : 2;
      continue;
    }

    result += character;
    index++;
  }

  return result;
}


/**
 * Normalizes the safe subset of archived MathJS-style function names accepted by
 * Vote's parser. Only the namespace prefix is removed; quoted text is data.
 */
export function normalizeVoteFormulaSource(source: string): string {
  let result = '';
  let quote: "'" | '"' | null = null;
  let index = 0;

  while (index < source.length) {
    const character = source[index];

    if (quote) {
      result += character;
      if (character === String.fromCharCode(92)) {
        const next = source[index + 1];
        if (next !== undefined) {
          result += next;
          index += 2;
          continue;
        }
      } else if (character === quote) {
        quote = null;
      }
      index++;
      continue;
    }

    if (character === "'" || character === '"') {
      quote = character;
      result += character;
      index++;
      continue;
    }

    const previous = source[index - 1];
    const isQualifiedProperty = previous !== undefined && /[A-Za-z0-9_$.]/.test(previous);
    if (!isQualifiedProperty && source.slice(index, index + 5).toLowerCase() === 'math.') {
      index += 5;
      continue;
    }

    result += character;
    index++;
  }

  return normalizeVoteStrictEquality(result);
}
