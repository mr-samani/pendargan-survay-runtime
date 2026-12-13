import { FormQuestionTypesEnum } from '@service-proxies/models';
import { describe, expect, it } from 'vitest';
import { hasInvalidRequiredPopupQuestion, isPopupQuestionVisible, projectPopupSectionQuestions } from './popup-section-state';
describe('Popup section projection', () => {
  it('uses runtime visibility before legacy flags and excludes EndForm/inactive/Group questions', () => {
    const base={isActive:true,runtimeEndForm:false,legacyVisibility:false};
    expect(isPopupQuestionVisible({...base,questionType:FormQuestionTypesEnum.Numeric,runtimeVisibility:true})).toBe(true);
    expect(isPopupQuestionVisible({...base,questionType:FormQuestionTypesEnum.Numeric,runtimeVisibility:false})).toBe(false);
    const projected=projectPopupSectionQuestions([
      {id:'visible',questionType:FormQuestionTypesEnum.Numeric},
      {id:'group',questionType:FormQuestionTypesEnum.Group},
      {id:'ended',questionType:FormQuestionTypesEnum.Numeric},
    ],item=>({questionType:item.questionType,isActive:true,runtimeEndForm:item.id==='ended',runtimeVisibility:true,legacyVisibility:false}));
    expect(projected.map(item=>item.id)).toEqual(['visible']);
  });
  it('validates only visible required questions and recognizes object-valued DynamicAnswer', () => {
    expect(hasInvalidRequiredPopupQuestion([
      {questionType:FormQuestionTypesEnum.Numeric,isActive:true,runtimeEndForm:false,isRequired:true,runtimeVisibility:false,legacyVisibility:false,answer:null},
      {questionType:FormQuestionTypesEnum.Numeric,isActive:true,runtimeEndForm:false,isRequired:true,runtimeVisibility:true,legacyVisibility:false,answer:5},
      {questionType:FormQuestionTypesEnum.DynamicAnswer,isActive:true,runtimeEndForm:false,isRequired:true,runtimeVisibility:true,legacyVisibility:false,answer:{identificationCode:0}},
    ])).toBe(false);
    expect(hasInvalidRequiredPopupQuestion([
      {questionType:FormQuestionTypesEnum.Numeric,isActive:true,runtimeEndForm:false,isRequired:true,runtimeVisibility:true,legacyVisibility:false,answer:null},
    ])).toBe(true);
  });
});
