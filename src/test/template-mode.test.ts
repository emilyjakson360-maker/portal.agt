import { describe, expect, it } from 'vitest';
import { isTemplateAccessiblePath, isTemplateEditorPath } from '@/lib/template-mode';

describe('Temporary template access', () => {
  it('opens only the three document template editors', () => {
    for (const type of ['quotation', 'delivery-note', 'tax-invoice']) {
      expect(isTemplateEditorPath(`/create/${type}`)).toBe(true);
    }
  });
  it('allows the login page while Cloud is paused', () => {
    expect(isTemplateAccessiblePath('/login')).toBe(true);
    expect(isTemplateAccessiblePath('/documents')).toBe(false);
  });
  it('does not open shared history, financial records, owner access or saved documents', () => {
    for (const path of ['/documents', '/profitloss', '/ain-control-access', '/edit/123', '/documents/123', '/create/unknown']) {
      expect(isTemplateEditorPath(path)).toBe(false);
    }
  });
});