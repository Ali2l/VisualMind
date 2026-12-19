const ar = Object.create(null);
const en = Object.create(null);
const names = [
  ['actor', 'شخص', 'Actor'], ['ui', 'واجهة', 'Interface'], ['client', 'عميل', 'Client'],
  ['service', 'خدمة', 'Service'], ['process', 'عملية', 'Process'], ['function', 'دالة', 'Function'],
  ['worker', 'عامل', 'Worker'], ['model', 'نموذج', 'Model'], ['agent', 'وكيل', 'Agent'],
  ['tool', 'أداة', 'Tool'], ['auth', 'مصادقة', 'Authentication'], ['decision', 'قرار', 'Decision'],
  ['store', 'مخزن', 'Store'], ['data', 'بيانات', 'Data'], ['cache', 'ذاكرة مؤقتة', 'Cache'],
  ['queue', 'طابور', 'Queue'], ['file', 'ملف', 'File'], ['event', 'حدث', 'Event'],
  ['external', 'خارجي', 'External'], ['network', 'شبكة', 'Network'], ['note', 'ملاحظة', 'Note'],
  ['concept', 'مفهوم', 'Concept'], ['state', 'حالة', 'State'], ['start', 'بداية', 'Start'],
  ['end', 'نهاية', 'End'], ['success', 'نجاح', 'Success'], ['error', 'خطأ', 'Error'],
  ['expand', 'وسّع المجموعة', 'Expand group'], ['collapse', 'اطوِ المجموعة', 'Collapse group'],
  ['boundary', 'حدود', 'Boundary'], ['layer', 'طبقة', 'Layer'], ['lane', 'مسار', 'Lane'],
  ['zone', 'منطقة', 'Zone'], ['flow', 'تدفّق', 'Flow'], ['async', 'غير متزامن', 'Asynchronous'],
  ['return', 'عودة', 'Return'], ['dependency', 'اعتماد', 'Dependency'], ['contains', 'يحتوي', 'Contains'],
  ['inherits', 'يرث', 'Inherits'], ['implements', 'يُطبّق', 'Implements'],
  ['relation', 'علاقة', 'Relation'], ['transition', 'انتقال', 'Transition'],
  ['compute', 'معالجة', 'Compute'], ['fitAll', 'إظهار الكل', 'Fit all'],
  ['connection', 'من {from} إلى {to}', 'From {from} to {to}'],
  ['fallback', 'تعذّر ترتيب الطبقات. استُخدمت شبكة.', 'Layered layout failed. Using a grid.']
];
for (const [key, arabic, english] of names) {
  ar[key] = arabic;
  en[key] = english;
}

export const strings = { ar, en };
