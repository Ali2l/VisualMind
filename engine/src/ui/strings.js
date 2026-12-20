// viewer.md §7. Keep each pair together so changes to either language are visible.
const ar = Object.create(null);
const en = Object.create(null);

function word(key, arabic, english) {
  ar[key] = arabic;
  en[key] = english;
}

// Levels and detail scopes
word('level.1', 'الصورة الكبيرة', 'Big picture');
word('level.2', 'المكوّنات', 'Components');
word('level.3', 'المسار', 'Flow');
word('level.4', 'الداخل', 'Internals');
word('level.5', 'متقدّم', 'Advanced');
word('tab.item', 'العنصر', 'Item');
word('tab.doc', 'نظرة عامة', 'Overview');

// Header and figure tools
word('top.search', 'بحث', 'Search');
word('top.tour', 'جولة مع شرح', 'Guided tour');
word('top.lang', 'English', 'العربية');
word('top.more', 'خيارات أكثر', 'More options');
word('top.theme', 'المظهر', 'Theme');
word('theme.auto', 'تلقائي', 'Auto');
word('theme.light', 'فاتح', 'Light');
word('theme.dark', 'داكن', 'Dark');
word('top.fullscreen', 'ملء الشاشة', 'Full screen');
word('top.help', 'مساعدة', 'Help');
word('top.export', 'تصدير', 'Export');
word('story.chapters', 'الفصول', 'Chapters');
word('story.contents', 'في هذه الصفحة', 'In this page');
word('story.complete', 'مكتمل', 'Complete');
word('story.chapter', '{i} من {n}', '{i} of {n}');
word('story.scenario', 'السيناريو', 'Scenario');
word('story.analogy', 'تشبيه من الحياة اليومية', 'A real-world analogy');
word('story.tools', 'خيارات العرض ومفتاح الرموز', 'View options and legend');
word('story.step', 'تفاصيل الخطوة', 'Step details');
word('tool.fit', 'ملاءمة', 'Fit');
word('tool.zoomin', 'تكبير', 'Zoom in');
word('tool.zoomout', 'تصغير', 'Zoom out');
word('legend', 'مفتاح الرموز', 'Legend');
word('focus.chip', 'التركيز: {owner}', 'Focus: {owner}');
word('focus.tour', 'الجولة', 'the tour');
word('focus.selection', 'العنصر المحدَّد', 'the selection');
word('focus.step', 'الخطوة {n}', 'step {n}');
word('focus.filter', 'الفلتر', 'the filter');
word('focus.clear', 'إلغاء التركيز', 'Clear focus');

// Status words
word('status.verified', 'مؤكَّد', 'Verified');
word('status.inferred', 'استنتاج', 'Inferred');
word('status.illustrative', 'مثال توضيحي', 'Illustrative');
word('status.conceptual', 'فكرة عامة', 'Conceptual');
word('status.proposed', 'مقترح', 'Proposed');
word('status.hypothetical', 'ماذا لو', 'What-if');
word('status.measured', 'قياس فعلي', 'Measured');
word('status.assumed', 'افتراض ما تحققنا منه', 'Assumed, not checked');
word('status.unknown', 'غير معروف', 'Unknown');
word('status.missing', 'ناقص', 'Missing');
word('status.checked', 'فحصه المولِّد', 'Renderer-checked');

// Basis words
word('basis.illustrative', 'مثال توضيحي', 'Illustrative');
word('basis.code-derived', 'من الكود', 'From the code');
word('basis.runtime', 'تشغيل فعلي', 'Live run');
word('basis.recorded', 'تشغيل مسجَّل', 'Recorded run');
word('basis.hypothetical', 'ماذا لو', 'What-if');
word('basis.conceptual', 'فكرة عامة', 'Conceptual');
word('basis.proposed', 'مقترح', 'Proposed');

// Outcomes
word('outcome.ok', 'تم', 'OK');
word('outcome.error', 'خطأ', 'Error');
word('outcome.warn', 'تنبيه', 'Warning');
word('outcome.wait', 'انتظار', 'Waiting');
word('outcome.retry', 'إعادة محاولة', 'Retry');
word('outcome.skip', 'تخطّي', 'Skipped');
word('outcome.info', 'معلومة', 'Info');
word('scenario.success', 'نجاح', 'Success');
word('scenario.failure', 'فشل', 'Failure');
word('scenario.partial', 'نجاح جزئي', 'Partial');
word('scenario.neutral', 'محايد', 'Neutral');

// Figure controls
word('play.restart', 'إعادة من البداية', 'Restart');
word('play.prev', 'السابق', 'Previous');
word('play.play', 'تشغيل', 'Play');
word('play.pause', 'إيقاف مؤقت', 'Pause');
word('play.next', 'التالي', 'Next');
word('play.replay', 'إعادة التشغيل', 'Replay');
word('play.speed', 'السرعة', 'Speed');
word('play.predict', 'خمّن قبل', 'Predict first');
word('play.steps', 'قائمة الخطوات', 'Steps list');
word('play.options', 'خيارات التشغيل', 'Playback options');
word('sim.step', 'خطوة واحدة', 'Single step');
word('sim.reset', 'إعادة ضبط', 'Reset');
word('sim.slow', 'أبطأ من الوقت الحقيقي', 'Slower than real time');
word('sim.diverged', 'توقّف النموذج: قيمة غير منتهية', 'Model stopped: a value is not finite');
word('sim.assumptions', 'الافتراضات', 'Assumptions');

// Story cards
word('counter.step', 'الخطوة {i} من {n}', 'Step {i} of {n}');
word('counter.stage', 'المرحلة {i} من {n}', 'Stage {i} of {n}');
word('counter.moment', 'اللحظة {i} من {n}', 'Moment {i} of {n}');
word('caption.invite', 'اضغط تشغيل وتابع: {title}', 'Press play and follow: {title}');
word('caption.paused', 'متوقف · Space يكمل', 'Paused · Space resumes');
word('caption.fork', 'المسار يتغيّر بعد الخطوة {k}', 'The path changes after step {k}');
word('caption.fork.start', 'المسار يختلف من أول خطوة', 'The path differs from the first step');
word('caption.outside', 'خارج هذا العرض', 'Outside this view');
word('caption.attempt', 'المحاولة {n}', 'Attempt {n}');
word('stepslist.off', 'ما تنفّذ مع هذي المدخلات', 'Not run with these inputs');
word('caption.end', 'انتهى المسار: {outcome}', 'Path finished: {outcome}');
word('recap.failure', 'جرّب مسار الفشل', 'Try the failure path');
word('recap.inputs', 'غيّر المدخلات', 'Change the inputs');
word('recap.again', 'أعد', 'Replay');
word('template.failed', 'تعذّر حساب القيمة', 'Value could not be computed');

// Scenarios and inputs
word('why.auto', 'السيناريو: {title}، لأن {because}', 'Scenario: {title}, because {because}');
word('why.auto.plain', 'السيناريو: {title}', 'Scenario: {title}');
word('why.manual', 'اختيارك أنت. بهذي المدخلات القواعد تختار: {title}', 'Picked by hand. With these inputs the rules choose: {title}');
word('why.follow', 'اتبع المدخلات', 'Follow inputs');
word('why.fixed', 'سيناريو ثابت في هذا العرض', 'Fixed scenario in this view');
word('strip.failure', 'انتقل لنقطة الفشل', 'Jump to failure');
word('strip.compare', 'قارن مع…', 'Compare with…');
word('strip.diverge', 'هنا يفترق المساران', 'Paths diverge here');
word('strip.close', 'إغلاق المقارنة', 'Close comparison');
word('inputs.label', 'المدخلات', 'Inputs');
word('inputs.open', 'غيّر المدخلات ({n})', 'Change inputs ({n})');
word('inputs.apply', 'طبّق', 'Apply');
word('inputs.random', 'عشوائي', 'Random');
word('inputs.reset', 'إعادة ضبط', 'Reset');
word('inputs.resetone', 'رجّع الافتراضي', 'Back to default');
word('input.invalid', 'قيمة غير صالحة', 'Invalid value');
word('input.on', 'نعم', 'Yes');
word('input.off', 'لا', 'No');
word('failure.point', 'نقطة الفشل', 'Failure point');
word('failure.suspected', 'نقطة فشل محتملة', 'Suspected failure point');

// Item details
word('item.empty', 'اختر أي مكوّن', 'Pick any component');
word('item.details', 'تفاصيل', 'Details');
word('item.open', 'افتح من الداخل', 'Open inside');
word('item.what', 'وش هو', 'What it is');
word('item.does', 'وش يسوّي', 'What it does');
word('item.why', 'ليش موجود', 'Why it exists');
word('item.receives', 'يستقبل', 'Receives');
word('item.produces', 'ينتج', 'Produces');
word('item.depends', 'يعتمد على', 'Depends on');
word('item.usedby', 'يستخدمه', 'Used by');
word('item.alldeps', 'كل اللي يعتمد عليه', 'Everything this depends on');
word('item.allusers', 'كل اللي يعتمد على هذا', 'Everything that depends on this');
word('item.reach', 'وصول بنيوي، استنتاج', 'Structural reachability, inferred');
word('item.state', 'حالته الآن', 'State now');
word('item.controls', 'مفاتيح التجربة', 'What-if controls');
word('item.elsewhere', 'يظهر أيضاً في', 'Also appears in');
word('item.absent', 'مو ظاهر هنا · موجود في: {views}', 'Not shown here · found in: {views}');
word('item.internals', 'الداخل', 'Internals');
word('item.advanced', 'متقدّم', 'Advanced');
word('item.code', 'وين في الكود', 'Where in the code');
word('item.more', '+{n} أخرى', '+{n} more');
word('item.members', '{n} عناصر', '{n} items');
word('data.base', 'مقارنة مع الخطوة {n}: {label}', 'Compared with step {n}: {label}');
word('data.changes', 'إظهار التغييرات', 'Show changes');
word('data.plain', 'بدون تعليم', 'Plain');
word('data.types', 'الأنواع', 'Types');
word('data.showmore', 'عرض المزيد', 'Show more');
word('mark.added', 'مضاف', 'Added');
word('mark.removed', 'محذوف', 'Removed');
word('mark.modified', 'معدَّل', 'Modified');
word('mark.transformed', 'محوَّل', 'Transformed');
word('mark.rejected', 'مرفوض', 'Rejected');
word('mark.masked', 'محجوب', 'Masked');
word('code.copy', 'نسخ المسار', 'Copy path');
word('code.copyManually', 'اضغط Ctrl+C', 'Press Ctrl+C');
word('code.copied', 'تم النسخ', 'Copied');
word('code.expand', 'عرض كل الأسطر', 'Show all lines');
word('origin.disk.commit', 'مقروء من الملف عند commit {sha}', 'Read from disk at commit {sha}');
word('origin.disk', 'مقروء من الملف', 'Read from disk');
word('origin.inline', 'مقطع كتبه المؤلف', 'Inline snippet written by the author');
word('origin.snapshot', 'نسخة مضمَّنة، ما أُعيدت قراءتها', 'Embedded snapshot, not re-read');
word('origin.cite', 'مرجع خارجي', 'Citation');
word('origin.reference', 'تطبيق مرجعي', 'Reference implementation');
word('origin.missing', 'الملف غير موجود', 'File not found');
word('origin.approx', 'تلوين تقريبي', 'Approximate colouring');

// Overview and introduction
word('start.title', 'المقدمة', 'Introduction');
word('frame.what', 'وش هو', 'What it is');
word('frame.does', 'وش يسوّي', 'What it does');
word('frame.solves', 'وش يحل', 'What it solves');
word('frame.why', 'ليش يهم', 'Why it matters');
word('frame.fits', 'وين مكانه', 'Where it fits');
word('analogy.limits', 'وين يوقف التشبيه', 'Where the analogy stops');
word('start.play', 'شغّل: {title}', 'Play: {title}');
word('start.pick', 'اختر أي مكوّن', 'Pick any component');
word('doc.objectives', 'الأهداف', 'Objectives');
word('doc.caveats', 'تنبيهات', 'Caveats');
word('doc.evidence', 'ملخّص الأدلة', 'Evidence summary');
word('doc.glossary', 'المصطلحات', 'Glossary');
word('doc.embedded', 'المحتوى المضمَّن', 'Embedded content');
word('doc.facts', 'عن المستند', 'About this document');
word('compare.criteria', 'المعايير', 'Criteria');
word('compare.verdict', 'الخلاصة', 'Verdict');
word('compare.when', 'اختر هذا إذا', 'Choose this when');
word('compare.best', 'الأفضل', 'Best');
word('compare.only', 'هنا فقط', 'Only here');
word('changes.summary', 'الملخّص', 'Summary');
word('changes.impact', 'الأثر', 'Impact');
word('changes.verify', 'التحقق', 'Verify');

// Guided mode, predictions and blocks
word('tour.next', 'التالي', 'Next');
word('tour.prev', 'السابق', 'Previous');
word('tour.exit', 'خروج', 'Exit');
word('tour.reveal', 'اكشف الجواب', 'Reveal the answer');
word('tour.resume', 'كمّل من الوقفة {n}', 'Continue from stop {n}');
word('tour.start', 'من البداية', 'From the start');
word('tour.recap', 'وش تعلّمنا', 'What we covered');
word('tour.can', 'أقدر أشرح {objective}', 'I can explain {objective}');
word('tour.deeper', 'تعمّق أكثر', 'Go deeper');
word('quiz.right', 'صح', 'Correct');
word('quiz.wrong', 'مو صحيح', 'Not correct');
word('steps.clear', 'مسح العلامات', 'Clear ticks');
word('hyp.confirmed', 'مؤكَّدة', 'Confirmed');
word('hyp.suspected', 'محتملة', 'Suspected');
word('hyp.ruled-out', 'مستبعدة', 'Ruled out');
word('hyp.untested', 'ما اختُبرت', 'Untested');
word('hyp.for', 'يدعمها', 'For');
word('hyp.against', 'ينفيها', 'Against');
word('log.illustrative', 'مثال توضيحي، مو سجل حقيقي', 'Illustrative example, not a real log');
word('trace.ours', 'كودنا', 'Our code');
word('figure.open', 'افتح', 'Open');
word('diff.before', 'قبل', 'Before');
word('diff.after', 'بعد', 'After');
word('formula.failed', 'تعذّر عرض المعادلة', 'The formula could not be drawn');
word('tone.info', 'معلومة', 'Note');
word('tone.tip', 'نصيحة', 'Tip');
word('tone.warn', 'تنبيه', 'Warning');
word('tone.danger', 'خطر', 'Danger');
word('tone.analogy', 'تشبيه', 'Analogy');
word('tone.model', 'الصورة الذهنية', 'Mental model');
word('tone.question', 'سؤال', 'Question');
word('tone.conflict', 'تعارض', 'Conflict');

// Views
word('timeline.illustrative', 'توضيحي', 'Illustrative');
word('event.compare', 'مقارنة', 'Compare');
word('event.swap', 'تبديل', 'Swap');
word('event.write', 'كتابة', 'Write');
word('event.read', 'قراءة', 'Read');
word('event.visit', 'زيارة', 'Visit');
word('event.push', 'إضافة', 'Push');
word('event.pop', 'سحب', 'Pop');
word('event.call', 'استدعاء', 'Call');
word('event.return', 'رجوع', 'Return');
word('event.found', 'وُجد', 'Found');
word('event.not-found', 'ما وُجد', 'Not found');
word('event.done', 'انتهى', 'Done');
word('event.info', 'ملاحظة', 'Note');
word('changes.side', 'جنباً إلى جنب', 'Side by side');
word('changes.overlay', 'فوق بعض', 'Overlay');
word('changes.files', 'الملفات', 'Files');
word('changes.both', 'الاثنين', 'Both');
word('changes.scope', '{m} من {n} ملفات متغيّرة معروضة', '{m} of {n} changed files shown');
word('changes.withheld', 'محجوب: ملف حسّاس', 'Withheld: sensitive file');
word('changes.untracked', 'غير متتبَّع', 'Untracked');
word('changes.binary', 'ملف ثنائي', 'Binary file');
word('changes.truncated', 'مقتطع', 'Truncated');

// Search, help and export
word('search.placeholder', 'ابحث عن مكوّن، عرض أو مصطلح', 'Search components, views or terms');
word('empty.search', 'ما فيه نتائج', 'No results');
word('help.title', 'اختصارات لوحة المفاتيح', 'Keyboard shortcuts');
word('help.keys', 'اختصارات بمفتاح واحد', 'Single-key shortcuts');
word('help.close', 'إغلاق', 'Close');
word('help.prevView', 'العرض السابق', 'Previous view');
word('help.nextView', 'العرض التالي', 'Next view');
word('help.status', 'حالة الدليل', 'Evidence status');
word('help.basis', 'أساس الشرح', 'Basis');
word('help.edges', 'أنواع الروابط', 'Edge styles');
word('help.temporary', 'رابط مؤقت', 'Temporary connector');
word('help.playback', 'شغّل المسار أو تنقّل خطوة بخطوة. الخطوات المتوازية تتحرك معاً. اختيار عنصر أو تغيير المدخلات يوقف التشغيل مؤقتاً.',
  'Play the path or move one position at a time. Parallel steps advance together. Selecting an item or changing a flow input pauses playback.');
word('doc.bytes', '{n} بايت', '{n} bytes');
word('doc.files', 'ملفات الكود: {n}', 'Code files: {n}');
word('export.png', 'تنزيل PNG', 'Download PNG');
word('export.svg', 'تنزيل SVG', 'Download SVG');
word('export.link', 'نسخ الرابط', 'Copy link');
word('export.doc', 'تنزيل المستند (.vx.json)', 'Download document (.vx.json)');

// Empty and error states
word('empty.view', 'ما فيه شي يُعرض هنا', 'Nothing to show here');
word('error.document', 'المستند فيه أخطاء وما يمكن عرضه', 'The document has errors and cannot be shown');
word('error.view', 'تعذّر عرض هذا العرض', 'This view could not be shown');
word('error.worker', 'تعذّر تشغيل الكود المخصّص لهذا العرض', 'The custom code of this view could not start');
word('error.budget', 'الكود المخصّص تجاوز الحد المسموح وتوقّف', 'The custom code exceeded its limit and was stopped');

// Type changes, accessible names and Unicode tooltips without a §7 wording entry.
word('data.transition', 'من {from} إلى {to}', '{from} to {to}');
word('data.expand', 'توسيع', 'Expand');
word('data.collapse', 'طيّ', 'Collapse');
word('unicode.ad', 'واصلة اختيارية', 'Soft hyphen');
word('unicode.200b', 'مسافة بعرض صفري', 'Zero width space');
word('unicode.200c', 'مانع وصل بعرض صفري', 'Zero width non-joiner');
word('unicode.200d', 'واصل بعرض صفري', 'Zero width joiner');
word('unicode.200e', 'علامة من اليسار إلى اليمين', 'Left-to-right mark');
word('unicode.200f', 'علامة من اليمين إلى اليسار', 'Right-to-left mark');
word('unicode.202a', 'تضمين من اليسار إلى اليمين', 'Left-to-right embedding');
word('unicode.202b', 'تضمين من اليمين إلى اليسار', 'Right-to-left embedding');
word('unicode.202c', 'إنهاء تنسيق الاتجاه', 'Pop directional formatting');
word('unicode.202d', 'فرض الاتجاه من اليسار إلى اليمين', 'Left-to-right override');
word('unicode.202e', 'فرض الاتجاه من اليمين إلى اليسار', 'Right-to-left override');
word('unicode.2060', 'واصل كلمات', 'Word joiner');
word('unicode.2066', 'عزل من اليسار إلى اليمين', 'Left-to-right isolate');
word('unicode.2067', 'عزل من اليمين إلى اليسار', 'Right-to-left isolate');
word('unicode.2068', 'عزل باتجاه أول حرف قوي', 'First strong isolate');
word('unicode.2069', 'إنهاء عزل الاتجاه', 'Pop directional isolate');
word('unicode.feff', 'مسافة غير فاصلة بعرض صفري', 'Zero width no-break space');
word('unicode.tag', 'محرف وسم يونيكود', 'Unicode tag character');
word('unicode.language', 'وسم اللغة', 'Language tag');
word('unicode.cancel', 'إلغاء الوسم', 'Cancel tag');

export const strings = { ar, en };
