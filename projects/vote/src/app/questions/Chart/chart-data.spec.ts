import { describe, expect, it } from 'vitest';
import type { DynamicDataOption } from '../../runtime/data/dynamic-data-http-loader';
import { projectSurveyChartRows, readSurveyChartSettings } from './chart-data';

const options: DynamicDataOption[] = [
  { dynamicDataUniqueId: 'source', identificationCode: 1, ordering: 1,
    jsonValuesDictionary: { region: 'North', sales: '12.5', returns: '2' } },
  { dynamicDataUniqueId: 'source', identificationCode: 2, ordering: 2,
    jsonValuesDictionary: { region: 'South', sales: '0', returns: 'not-a-number' } },
  { dynamicDataUniqueId: 'source', identificationCode: 3, ordering: 3,
    jsonValuesDictionary: { region: '', sales: '99', returns: '3' } },
];

describe('survey chart data projection', () => {
  it('preserves record order, zero values and independent series while ignoring invalid cells', () => {
    const settings = readSurveyChartSettings([
      { title: 'Sales', nameSpace: 'sales', chartType: 'column' },
      { title: 'Returns', nameSpace: 'returns', chartType: 'line' },
    ]);
    expect(projectSurveyChartRows(options, 'region', settings)).toEqual([
      { category: 'North', values: [
        { seriesTitle: 'Sales', chartType: 'column', value: 12.5 },
        { seriesTitle: 'Returns', chartType: 'line', value: 2 },
      ] },
      { category: 'South', values: [
        { seriesTitle: 'Sales', chartType: 'column', value: 0 },
      ] },
    ]);
  });

  it('rejects malformed chart settings and normalizes unknown types safely', () => {
    expect(readSurveyChartSettings([null, {}, { title: 'Missing namespace' }])).toEqual([]);
    expect(readSurveyChartSettings([{ title: 'Sales', nameSpace: 'sales', chartType: 'unknown' }]))
      .toEqual([{ title: 'Sales', nameSpace: 'sales', chartType: 'column' }]);
  });

  it('returns no rows when the category or series configuration is missing', () => {
    expect(projectSurveyChartRows(options, '', [{ title: 'Sales', nameSpace: 'sales', chartType: 'column' }])).toEqual([]);
    expect(projectSurveyChartRows(options, 'region', [])).toEqual([]);
  });
});
