import { ReceiptTemplateProps, ReceiptTemplateName } from '../types';
import { ThermalTemplate } from './ThermalTemplate';
import { StandardTemplate } from './StandardTemplate';
import { ModernTemplate } from './ModernTemplate';
import { MinimalTemplate } from './MinimalTemplate';
import { ClassicTemplate } from './ClassicTemplate';
import React from 'react';

export type ReceiptTemplateComponent = React.ComponentType<ReceiptTemplateProps>;

export const templates: Record<ReceiptTemplateName, ReceiptTemplateComponent> = {
  thermal: ThermalTemplate,
  standard: StandardTemplate,
  modern: ModernTemplate,
  minimal: MinimalTemplate,
  classic: ClassicTemplate,
};

export function getTemplate(name: ReceiptTemplateName | string): ReceiptTemplateComponent {
  const templateName = name as ReceiptTemplateName;
  return templates[templateName] || templates.thermal;
}

export { ThermalTemplate, StandardTemplate, ModernTemplate, MinimalTemplate, ClassicTemplate };

