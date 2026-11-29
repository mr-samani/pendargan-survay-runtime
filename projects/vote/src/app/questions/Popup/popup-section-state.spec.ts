import { FormQuestionTypesEnum } from '@service-proxies/models';
import { describe, expect, it } from 'vitest';
import { hasInvalidRequiredPopupQuestion, isPopupQuestionVisible, projectPopupSectionQuestions } from './popup-section-state';
describe('Popup section projection', () => {
  it('uses runtime visibility before legacy flags and excludes EndForm/inactive/Group questions', () => {
    const base={isActive:true,dontShow:false,runtimeEndForm:false,legacyVisibility:false};
    expect(isPopupQuestionVisible({...base,questionType:FormQuestionTypesEnum.Numeric,runtimeVisibility:true})).toBe(true);
    expect(isPopupQuestionVisible({...base,questionType:FormQuestionTypesEnum.Numeric,runtimeVisibility:false})).toBe(false);
    const projected=projectPopupSectionQuestions([
      {...base,questionType:FormQuestionTypesEnum.Numeric,runtimeVisibility:true},
      {...base,questionType:FormQuestionTypesEnum.Group,runtimeVisibility:true},
      {...base,questionType:FormQuestionTypesEnum.Numeric,runtimeVisibility:true,runtimeEndForm:true},
    ]);
    expect(projected).toHaveLength(1);
  });
  it('validates only visible required questions and recognizes object-valued DynamicAnswer', () => {
    expect(hasInvalidRequiredPopupQuestion([
      {questionType:FormQuestionTypesEnum.Numeric,isActive:true,isRequired:true,runtimeVisibility:false,answer:null},
      {questionType:FormQuestionTypesEnum.Numeric,isActive:true,isRequired:true,runtimeVisibility:true,answer:5},
      {questionType:FormQuestionTypesEnum.DynamicAnswer,isActive:true,isRequired:true,runtimeVisibility:true,answer:{identificationCode:0}},
    ])).toBe(false);
    expect(hasInvalidRequiredPopupQuestion([
      {questionType:FormQuestionTypesEnum.Numeric,isActive:true,isRequired:true,runtimeVisibility:true,answer:null},
    ])).toBe(true);
  });
});
