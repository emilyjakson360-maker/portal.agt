/** Temporary presentation-only mode while Cloud is paused. Never grants membership. */
export const TEMPLATE_ONLY_MODE = false;

export function isTemplateEditorPath(path: string): boolean {
  return ['/create/quotation', '/create/delivery-note', '/create/tax-invoice'].includes(path);
}

export function isTemplateAccessiblePath(path: string): boolean {
  return path === '/login' || isTemplateEditorPath(path);
}