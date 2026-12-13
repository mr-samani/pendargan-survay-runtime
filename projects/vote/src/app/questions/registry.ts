import { FormQuestionTypesEnum } from '@service-proxies/models';
import { createQuestionRendererRegistry } from './definitions';

export const REGISTRED_QUESTIONS = createQuestionRendererRegistry({
  [FormQuestionTypesEnum.CustomMaskShortText]: () =>
    import('./ScalarAnswer/ScalarAnswer').then((module) => module.ScalarAnswer),
  [FormQuestionTypesEnum.ShortText]: () =>
    import('./ScalarAnswer/ScalarAnswer').then((module) => module.ScalarAnswer),
  [FormQuestionTypesEnum.LongText]: () =>
    import('./ScalarAnswer/ScalarAnswer').then((module) => module.ScalarAnswer),
  [FormQuestionTypesEnum.Numeric]: () =>
    import('./ScalarAnswer/ScalarAnswer').then((module) => module.ScalarAnswer),
  [FormQuestionTypesEnum.Date]: () =>
    import('./ScalarAnswer/ScalarAnswer').then((module) => module.ScalarAnswer),
  [FormQuestionTypesEnum.Time]: () =>
    import('./ScalarAnswer/ScalarAnswer').then((module) => module.ScalarAnswer),
  [FormQuestionTypesEnum.Email]: () =>
    import('./ScalarAnswer/ScalarAnswer').then((module) => module.ScalarAnswer),
  [FormQuestionTypesEnum.Phone]: () =>
    import('./ScalarAnswer/ScalarAnswer').then((module) => module.ScalarAnswer),
  [FormQuestionTypesEnum.Mobile]: () =>
    import('./ScalarAnswer/ScalarAnswer').then((module) => module.ScalarAnswer),
  [FormQuestionTypesEnum.NationalCode]: () =>
    import('./ScalarAnswer/ScalarAnswer').then((module) => module.ScalarAnswer),
  [FormQuestionTypesEnum.PostalCode]: () =>
    import('./ScalarAnswer/ScalarAnswer').then((module) => module.ScalarAnswer),

  [FormQuestionTypesEnum.Dropdown]: () =>
    import('./LegacyInput/LegacyInput').then((module) => module.LegacyInput),
  [FormQuestionTypesEnum.Point]: () =>
    import('./LegacyInput/LegacyInput').then((module) => module.LegacyInput),
  [FormQuestionTypesEnum.Point_NumericScale]: () =>
    import('./LegacyInput/LegacyInput').then((module) => module.LegacyInput),
  [FormQuestionTypesEnum.NPS]: () =>
    import('./LegacyInput/LegacyInput').then((module) => module.LegacyInput),
  [FormQuestionTypesEnum.Rating]: () =>
    import('./LegacyInput/LegacyInput').then((module) => module.LegacyInput),
  [FormQuestionTypesEnum.Emoji]: () =>
    import('./LegacyInput/LegacyInput').then((module) => module.LegacyInput),
  [FormQuestionTypesEnum.HasPriority]: () =>
    import('./LegacyInput/LegacyInput').then((module) => module.LegacyInput),
  [FormQuestionTypesEnum.SkuCount]: () =>
    import('./LegacyInput/LegacyInput').then((module) => module.LegacyInput),
  [FormQuestionTypesEnum.Matrix]: () =>
    import('./LegacyInput/LegacyInput').then((module) => module.LegacyInput),
  [FormQuestionTypesEnum.Matrix_Radio]: () =>
    import('./LegacyInput/LegacyInput').then((module) => module.LegacyInput),
  [FormQuestionTypesEnum.Matrix_Checkbox]: () =>
    import('./LegacyInput/LegacyInput').then((module) => module.LegacyInput),
  [FormQuestionTypesEnum.Matrix_MultiNumeric]: () =>
    import('./LegacyInput/LegacyInput').then((module) => module.LegacyInput),
  [FormQuestionTypesEnum.Matrix_MultiShortText]: () =>
    import('./LegacyInput/LegacyInput').then((module) => module.LegacyInput),
  [FormQuestionTypesEnum.Matrix_Dynamic]: () =>
    import('./MatrixDynamic/MatrixDynamic').then((module) => module.MatrixDynamic),
  [FormQuestionTypesEnum.HtmlFrame]: () =>
    import('./HtmlFrame/HtmlFrame').then((module) => module.HtmlFrame),
  [FormQuestionTypesEnum.Chart]: () =>
    import('./Chart/Chart').then((module) => module.Chart),
  [FormQuestionTypesEnum.Location]: () =>
    import('./Location/Location').then((module) => module.Location),
  [FormQuestionTypesEnum.Captcha]: () =>
    import('./Captcha/Captcha').then((module) => module.Captcha),

  [FormQuestionTypesEnum.UniqueSelectWithImageOptions]: () =>
    import('./UniqueSelect/UniqueSelect').then((module) => module.UniqueSelect),
  [FormQuestionTypesEnum.MultiSelectWithImageOptions]: () =>
    import('./MultiSelect/MultiSelect').then((module) => module.MultiSelect),
  [FormQuestionTypesEnum.UniqueSelect]: () =>
    import('./UniqueSelect/UniqueSelect').then((module) => module.UniqueSelect),

  [FormQuestionTypesEnum.MultiSelect]: () =>
    import('./MultiSelect/MultiSelect').then((module) => module.MultiSelect),

  [FormQuestionTypesEnum.DynamicAnswer]: () =>
    import('./DynamicAnswer/DynamicAnswer').then((module) => module.DynamicAnswer),

  [FormQuestionTypesEnum.SkuCount_Dynamic]: () =>
    import('./SkuCountDynamic/SkuCountDynamic').then((module) => module.SkuCountDynamic),
  [FormQuestionTypesEnum.RetailAudit]: () =>
    import('./RetailAudit/RetailAudit').then((module) => module.RetailAudit),
  [FormQuestionTypesEnum.Group]: () =>
    import('./Group/Group').then((module) => module.Group),
  [FormQuestionTypesEnum.RecordsOtherForms]: () =>
    import('./RecordsOtherForms/RecordsOtherForms').then((module) => module.RecordsOtherForms),
  [FormQuestionTypesEnum.OpenPopUpSection]: () =>
    import('./Popup/Popup').then((module) => module.Popup),
});


/** Types rendered by the Vote host shell and intentionally excluded from the generic registry. */
export const HOST_INTEGRATED_QUESTION_TYPES = Object.freeze([
  FormQuestionTypesEnum.FileUpload,
  FormQuestionTypesEnum.VoiceRecord,
  FormQuestionTypesEnum.Payment,
] as const);

/** Question types currently backed by a concrete runtime renderer. */
export const SUPPORTED_QUESTION_RENDERER_TYPES = Object.freeze([
  FormQuestionTypesEnum.ShortText,
  FormQuestionTypesEnum.LongText,
  FormQuestionTypesEnum.Numeric,
  FormQuestionTypesEnum.Date,
  FormQuestionTypesEnum.Time,
  FormQuestionTypesEnum.Email,
  FormQuestionTypesEnum.Phone,
  FormQuestionTypesEnum.Mobile,
  FormQuestionTypesEnum.NationalCode,
  FormQuestionTypesEnum.PostalCode,
  FormQuestionTypesEnum.CustomMaskShortText,
  FormQuestionTypesEnum.Dropdown,
  FormQuestionTypesEnum.UniqueSelect,
  FormQuestionTypesEnum.MultiSelect,
  FormQuestionTypesEnum.UniqueSelectWithImageOptions,
  FormQuestionTypesEnum.MultiSelectWithImageOptions,
  FormQuestionTypesEnum.Point,
  FormQuestionTypesEnum.Point_NumericScale,
  FormQuestionTypesEnum.NPS,
  FormQuestionTypesEnum.Rating,
  FormQuestionTypesEnum.Emoji,
  FormQuestionTypesEnum.HasPriority,
  FormQuestionTypesEnum.Matrix,
  FormQuestionTypesEnum.Matrix_Radio,
  FormQuestionTypesEnum.Matrix_Checkbox,
  FormQuestionTypesEnum.Matrix_MultiNumeric,
  FormQuestionTypesEnum.Matrix_MultiShortText,
  FormQuestionTypesEnum.Matrix_Dynamic,
  FormQuestionTypesEnum.DynamicAnswer,
  FormQuestionTypesEnum.SkuCount,
  FormQuestionTypesEnum.SkuCount_Dynamic,
  FormQuestionTypesEnum.RetailAudit,
  FormQuestionTypesEnum.Group,
  FormQuestionTypesEnum.RecordsOtherForms,
  FormQuestionTypesEnum.OpenPopUpSection,
  FormQuestionTypesEnum.HtmlFrame,
  FormQuestionTypesEnum.Chart,
  FormQuestionTypesEnum.Location,
  FormQuestionTypesEnum.Captcha,
] as const);
