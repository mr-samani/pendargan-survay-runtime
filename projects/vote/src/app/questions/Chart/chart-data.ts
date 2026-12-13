import type { DynamicDataOption } from '../../runtime/data/dynamic-data-http-loader';

export type SurveyChartType = 'column' | 'line' | 'spline' | 'area' | 'pie' | 'gauge';
export interface SurveyChartSeriesSetting {
  readonly title: string;
  readonly nameSpace: string;
  readonly chartType: SurveyChartType;
}
export interface SurveyChartValue {
  readonly seriesTitle: string;
  readonly chartType: SurveyChartType;
  readonly value: number;
}
export interface SurveyChartRow {
  readonly category: string;
  readonly values: readonly SurveyChartValue[];
}

/** Projects the archived Chart DTO settings into a stable, accessible data view. */
export function projectSurveyChartRows(
  options: readonly DynamicDataOption[],
  categoryNamespace: string,
  settings: readonly SurveyChartSeriesSetting[],
): readonly SurveyChartRow[] {
  if (!categoryNamespace || settings.length === 0) return Object.freeze([]);
  const rows: SurveyChartRow[] = [];
  for (const option of options) {
    const dictionary = option.jsonValuesDictionary;
    const category = dictionary?.[categoryNamespace]?.trim();
    if (!category) continue;
    const values: SurveyChartValue[] = [];
    for (const setting of settings) {
      if (!setting.nameSpace) continue;
      const raw = dictionary?.[setting.nameSpace];
      if (raw === undefined || raw.trim() === '') continue;
      const value = Number(raw);
      if (!Number.isFinite(value)) continue;
      values.push(Object.freeze({
        seriesTitle: setting.title,
        chartType: setting.chartType,
        value,
      }));
    }
    if (values.length) rows.push(Object.freeze({ category, values: Object.freeze(values) }));
  }
  return Object.freeze(rows);
}

export function readSurveyChartSettings(value: unknown): readonly SurveyChartSeriesSetting[] {
  if (!Array.isArray(value)) return Object.freeze([]);
  const result: SurveyChartSeriesSetting[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    if (typeof record['nameSpace'] !== 'string' || !record['nameSpace']) continue;
    const chartType = normalizeChartType(record['chartType']);
    result.push(Object.freeze({
      title: typeof record['title'] === 'string' ? record['title'] : record['nameSpace'],
      nameSpace: record['nameSpace'],
      chartType,
    }));
  }
  return Object.freeze(result);
}

function normalizeChartType(value: unknown): SurveyChartType {
  switch (value) {
    case 'line':
    case 'spline':
    case 'area':
    case 'pie':
    case 'gauge':
      return value;
    default:
      return 'column';
  }
}
