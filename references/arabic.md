# Language and wording

Read this before writing the prose of a document. It covers Arabic style, how Arabic and
English mix, and what the English text should be.

## 1. The voice

Write the way a senior Saudi engineer explains something to a colleague at a whiteboard:
clear, direct, friendly, never childish and never stiff.

- Simple Arabic that every reader understands, with the everyday words Saudis use when they
  explain: "وش", "ليش", "كيف", "عشان", "بعدين", "هنا", "لاحظ", "تخيّل", "خلّنا نشوف",
  "يعني", "مثلاً".
- No heavy dialect spelling that slows reading, and no formal filler such as "حيث أنّ",
  "بناءً على ما سبق", "تجدر الإشارة إلى".
- Short sentences. One idea in a sentence. Say who does what, then why.
- Speak to the reader as "أنت": "لاحظ إن…", "جرّب تغيّر…".
- Do not oversimplify. The reader is a professional in software quality assurance and
  automation with a computer science background.

| Instead of | Write |
|---|---|
| "يقوم الخادم بعملية التحقق من صحة الرمز المميز" | "الـ server يتحقق من الـ token" |
| "بناءً على ما سبق يتضح أن الطلب قد فشل" | "عشان كذا الطلب فشل" |
| "سوف نستعرض فيما يلي المكونات" | "خلّنا نشوف المكوّنات وحدة وحدة" |
| "ماذا يحدث إذا انقطع الاتصال بقاعدة البيانات؟" | "وش يصير لو الـ database طاحت؟" |

## 2. Technical terms stay in English

- Keep in English, in Latin letters, exactly as written in the source: technical terms
  (`request`, `token`, `cache`, `queue`), programming keywords, identifiers, class and
  function names, file names and paths, API names, HTTP methods and status codes, commands,
  mathematical notation.
- Never transliterate ("ريكويست", "توكن") and never translate an identifier.
- Join the Arabic article or preposition with "الـ", "للـ", "بالـ", "من الـ" followed by a
  space: "الـ API", "للـ worker", "بالـ token".
- The first time a term appears that the reader may not know, explain it in the same place,
  in a few words: "الـ cache (ذاكرة سريعة تحفظ النتائج مؤقتاً)". Add the term to the glossary
  when the document uses it more than twice.
- A general idea may use the Arabic word when it reads naturally ("الطلب يوصل للـ server");
  the technical object keeps its English name (`POST /orders`).

## 3. Marking technical text

Put identifiers, paths, code, commands, flags and values with units inside backticks, in
prose and in labels: `` `login()` ``, `` `/api/orders` ``, `` `--deep` ``, `` `250 ms` ``,
`` `200 OK` ``. The page then draws them left to right and keeps their characters in order.
Unmarked technical text inside an Arabic sentence can be displayed reversed.

A label that is only a technical name is a plain string and needs no Arabic: `"API Gateway"`,
`"POST /orders"`. Never put an arrow character in text; the page draws arrows itself.

## 4. Numbers and punctuation

- Digits are always 0 to 9 (Latin), also in Arabic text.
- Arabic sentences use Arabic punctuation: "،" and "؟" and "؛".
- No Arabic letter stretching and no decorative characters.

## 5. The English text

The `en` text says the same thing in natural, plain English. It is not a word-for-word
translation, and it keeps the same technical terms. Keep both versions about the same
length, so the page layout stays stable when the reader switches language.

## 6. Recurring wording

| Meaning | Arabic | English |
|---|---|---|
| The mental model to keep | "النموذج الذهني" | "Mental model" |
| Where the analogy stops | "وين يوقف التشبيه" | "Where the analogy breaks" |
| Step in a flow | "خطوة" | "step" |
| Happy path | "المسار الطبيعي" | "happy path" |
| Failure path | "مسار الفشل" | "failure path" |
| What if | "وش يصير لو…" | "What if…" |
| Before and after | "قبل وبعد" | "before and after" |
| Try it yourself | "جرّب بنفسك" | "Try it" |
| Verified from the code | "مؤكَّد من الكود" | "verified in code" |
| My inference | "استنتاج" | "inferred" |
| Example for teaching | "مثال توضيحي" | "illustrative" |
| Not known | "غير معروف" | "unknown" |

## 7. A step, written well

This fragment supplies the `label` and `text` of a flow step.

```json
{
  "label": "`POST /orders`",
  "text": {
    "ar": "الـ Web App يرسل الطلب للـ API Gateway ومعه الـ token، عشان الـ Gateway يعرف مين المستخدم قبل ما يمرّر الطلب.",
    "en": "The Web App sends the order to the API Gateway together with the token, so the Gateway knows who the user is before passing the request on."
  }
}
```

## 8. The reply in the conversation

Same voice, short. Example after rendering a page:

```
جاهز: file:///…/2026-12-18-order-flow.html

الصفحة فيها رحلة الطلب من الضغط على الزر إلى حفظه في الـ database، مع 3 مسارات فشل.
ابدأ بزر التشغيل، وبعدها جرّب تطفّي الـ database من بطاقة «غيّر المدخلات» في بداية الفصل.

النموذج الذهني: الـ Gateway بوّابة تتحقق من الهوية، والـ Order Service هو اللي يقرّر، والـ database آخر محطة.

مؤكَّد من الكود: المسار الطبيعي ومسار الـ 401. استنتاج: إعادة المحاولة بعد الـ timeout.
```
