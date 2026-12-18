export const strings = { ar: Object.create(null), en: Object.create(null) };

function wording(key, ar, en) {
  strings.ar[key] = ar;
  strings.en[key] = en;
}

wording('input.array', 'المصفوفة', 'Array');
wording('input.target', 'القيمة المطلوبة', 'Target');
wording('input.pivot', 'اختيار Pivot', 'Pivot');
wording('input.start', 'عقدة البداية', 'Start node');
wording('input.order', 'ترتيب الزيارة', 'Traversal order');
wording('input.ops', 'العمليات', 'Operations');
wording('input.n', 'قيمة n', 'n');
wording('input.method', 'طريقة الحساب', 'Method');
wording('counter.comparisons', 'المقارنات', 'Comparisons');
wording('counter.swaps', 'التبديلات', 'Swaps');
wording('counter.writes', 'عمليات الكتابة', 'Writes');
wording('counter.visits', 'الزيارات', 'Visits');
wording('counter.edgeChecks', 'مرات فحص الروابط', 'Edge checks');
wording('counter.pushes', 'الإضافات', 'Pushes');
wording('counter.pops', 'عمليات السحب', 'Pops');
wording('counter.calls', 'الاستدعاءات', 'Calls');
wording('counter.additions', 'عمليات الجمع', 'Additions');

wording('linear-search.loop', 'نقرأ القيمة عند الفهرس {i}.', 'Read the value at index {i}.');
wording('linear-search.found', 'وجدنا {target} عند الفهرس {i}.', 'Found {target} at index {i}.');
wording('binary-search.init', 'نبدأ بالبحث في المصفوفة كاملة.', 'Start with the entire array.');
wording('binary-search.loop', 'نبحث من الفهرس {lo} إلى {hi}.', 'Search from index {lo} through {hi}.');
wording('binary-search.mid', 'فهرس المنتصف هو {mid}.', 'The middle index is {mid}.');
wording('binary-search.go-left', 'القيمة أكبر من المطلوب، فنستبعد النصف الأيمن مع المنتصف.', 'The value is too large. Discard the midpoint and everything to its right.');
wording('binary-search.go-right', 'القيمة أصغر من المطلوب، فنستبعد النصف الأيسر مع المنتصف.', 'The value is too small. Discard the midpoint and everything to its left.');
wording('binary-search.found', 'وجدنا {target} عند الفهرس {mid}.', 'Found {target} at index {mid}.');
for (const id of ['linear-search', 'binary-search']) {
  wording(id + '.compare', 'نقارن {value} بالقيمة المطلوبة {target}.', 'Compare {value} with the target {target}.');
  wording(id + '.not-found', 'انتهى البحث ولم نجد {target}.', 'The search ended without finding {target}.');
}

wording('bubble-sort.outer', 'ننقل أكبر قيمة متبقية إلى الفهرس {end}.', 'Move the largest remaining value to index {end}.');
wording('bubble-sort.inner', 'نقرأ العنصرين المتجاورين عند {i} و{j}.', 'Read the adjacent items at {i} and {j}.');
wording('bubble-sort.compare', 'هل {left} أكبر من {right}؟', 'Is {left} greater than {right}?');
wording('bubble-sort.swap', 'نبدّل موضعي {left} و{right}.', 'Swap {left} and {right}.');
wording('insertion-sort.outer', 'نوسّع الجزء المرتّب ليشمل الفهرس {i}.', 'Extend the sorted prefix through index {i}.');
wording('insertion-sort.pick', 'نحتفظ بالقيمة {key} لإدراجها.', 'Hold {key} for insertion.');
wording('insertion-sort.compare', 'هل نحتاج إلى إزاحة {value} لإدراج {key}؟', 'Does {value} need to move to make room for {key}?');
wording('insertion-sort.shift', 'نزيح {value} خانة إلى اليمين.', 'Shift {value} one place to the right.');
wording('insertion-sort.insert', 'نكتب {key} عند الفهرس {j}.', 'Write {key} at index {j}.');
wording('merge-sort.split', 'نفحص الجزء من {lo} إلى {hi} ونحدّد منتصفه عند {mid}.', 'Examine indices {lo} through {hi}, with midpoint {mid}.');
wording('merge-sort.merge', 'ننسخ النصفين المرتّبين إلى المصفوفة المساعدة.', 'Copy both sorted halves to the auxiliary array.');
wording('merge-sort.compare', 'نقارن {left} و{right} لاختيار القيمة التالية.', 'Compare {left} and {right} to choose the next value.');
wording('merge-sort.write', 'نكتب {value} عند الفهرس {k}.', 'Write {value} at index {k}.');
wording('quick-sort.partition', 'نفحص الجزء من الفهرس {lo} إلى {hi}.', 'Examine the partition from index {lo} through {hi}.');
wording('quick-sort.pivot', 'نضع Pivot بقيمة {pivot} في نهاية الجزء.', 'Put pivot {pivot} at the end of the partition.');
wording('quick-sort.compare', 'هل {value} أصغر من Pivot بقيمة {pivot}؟', 'Is {value} smaller than pivot {pivot}?');
wording('quick-sort.swap', 'ننقل {value} إلى الجزء الأصغر بتبديل الفهرسين {i} و{j}.', 'Swap indices {i} and {j} to move {value} into the smaller partition.');
wording('quick-sort.place-pivot', 'استقرّ Pivot بقيمة {pivot} عند الفهرس {i}.', 'Pivot {pivot} is in its final position at index {i}.');
for (const id of ['merge-sort', 'quick-sort']) {
  wording(id + '.recurse-left', 'نرتّب الجزء الأيسر أولًا.', 'Sort the left part first.');
  wording(id + '.recurse-right', 'نرتّب الجزء الأيمن.', 'Sort the right part.');
}
for (const id of ['bubble-sort', 'insertion-sort', 'merge-sort', 'quick-sort']) {
  wording(id + '.done', 'اكتمل ترتيب المصفوفة تصاعديًا.', 'The array is sorted in ascending order.');
}

for (const id of ['bfs', 'dfs']) {
  wording(id + '.init', 'نبدأ من العقدة {start}.', 'Start at node {start}.');
  wording(id + '.visit', 'نضيف {node} إلى ترتيب الزيارة.', 'Append {node} to the visit order.');
  wording(id + '.neighbor', 'نفحص الرابط من {node} إلى {next}.', 'Check the edge from {node} to {next}.');
  wording(id + '.done', 'زرنا كل العقد التي يمكن الوصول إليها من {start} وعددها {visits}.', 'Visited all {visits} nodes reachable from {start}.');
}
wording('bfs.loop', 'العقدة {node} في مقدمة Queue.', 'Node {node} is at the front of the queue.');
wording('bfs.dequeue', 'نسحب {node} من مقدمة Queue.', 'Dequeue {node} from the front.');
wording('bfs.enqueue', 'نضيف {next} إلى نهاية Queue ونسجّل المسافة.', 'Enqueue {next} and record its distance.');
wording('dfs.loop', 'العقدة {node} أعلى Stack.', 'Node {node} is on top of the stack.');
wording('dfs.pop', 'انتهى فحص جيران {node}، فنزيلها من Stack.', 'All neighbors of {node} have been checked. Pop it from the stack.');
wording('dfs.push', 'نضع {next} أعلى Stack لزيارتها الآن.', 'Push {next} onto the stack to visit it next.');
wording('tree-traversal.visit', 'نضيف قيمة العقدة {node} إلى الناتج.', 'Append the value of node {node} to the output.');
wording('tree-traversal.go-left', 'ننتقل من {node} إلى الفرع الأيسر {child}.', 'Descend from {node} to the left child {child}.');
wording('tree-traversal.go-right', 'ننتقل من {node} إلى الفرع الأيمن {child}.', 'Descend from {node} to the right child {child}.');
wording('tree-traversal.return', 'اكتملت زيارة الفرع الذي يبدأ عند {node}.', 'Return from the subtree rooted at {node}.');
wording('tree-traversal.enqueue', 'نضيف {node} إلى نهاية Queue.', 'Enqueue {node} at the back.');
wording('tree-traversal.dequeue', 'نسحب {node} من مقدمة Queue.', 'Dequeue {node} from the front.');
wording('tree-traversal.done', 'اكتملت زيارة الشجرة بترتيب {order}.', 'Finished the {order} traversal.');

wording('stack-queue.push', 'نضيف {value} أعلى Stack.', 'Push {value} onto the stack.');
wording('stack-queue.pop', 'نسحب {value} من أعلى Stack.', 'Pop {value} from the stack.');
wording('stack-queue.enqueue', 'نضيف {value} إلى نهاية Queue.', 'Enqueue {value} at the back.');
wording('stack-queue.dequeue', 'نسحب {value} من مقدمة Queue.', 'Dequeue {value} from the front.');
wording('stack-queue.underflow', 'تعذّر تنفيذ {op} لأن البنية فارغة.', 'Cannot perform {op} on an empty structure.');
wording('stack-queue.done', 'انتهينا من معالجة {operations} من العمليات.', 'Processed all {operations} operations.');
wording('fibonacci.base', 'عند {k} نستخدم القيمة الأساسية {value}.', 'Use the base value {value} at index {k}.');
wording('fibonacci.recurse', 'لحساب الحد {k} نحتاج إلى الحدّين السابقين.', 'Find the two preceding terms to compute term {k}.');
wording('fibonacci.memo-hit', 'نستخدم القيمة المحفوظة {value} للحد {k}.', 'Reuse the cached value {value} for term {k}.');
wording('fibonacci.memo-store', 'نحفظ {value} للحد {k} لاستخدامها لاحقًا.', 'Cache {value} for term {k}.');
wording('fibonacci.add', 'نجمع {previous} و{beforePrevious} فنحصل على {value}.', 'Add {previous} and {beforePrevious} to get {value}.');
wording('fibonacci.return', 'نعيد القيمة {value} للحد {k}.', 'Return {value} for term {k}.');
wording('fibonacci.done', 'قيمة الحد {n} هي {value}.', 'Term {n} is {value}.');

/** @param {{key:string,params?:object}} wording @returns {{ar:string,en:string}} */
export function caption({ key, params = {} }) {
  const fill = template => template.replace(/\{(\w+)\}/g, (_, name) => String(params[name]));
  return { ar: fill(strings.ar[key]), en: fill(strings.en[key]) };
}
