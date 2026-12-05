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
