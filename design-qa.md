# Журнал визуальных проверок

Записи сохраняют согласованные решения, результаты сравнений и ограничения проверок.

Порядок новых проверок описан в [UI Design Review](docs/UI_DESIGN_REVIEW.md).

## Admin

### ConfirmDialog — 2026-12-31

- **Объём.** TASK-A197: общий диалог подтверждения с длинным описанием при высоте
  400 px. Прокручивается описание; заголовок и обе кнопки остаются видимыми.
- **Визуальная проверка.** Независимый UI Design Guard просмотрел свежие снимки
  на ширинах 320, 640, 768, 1024 и 1280 px. Утверждённые цвета, типографика,
  отступы, размеры controls и короткий диалог сохранены. Строгий прежний snapshot
  короткого диалога прошёл без обновления эталона.
- **Состояния и доступность.** Проверены первоначальный фокус Cancel,
  Tab/Shift+Tab, прокрутка с клавиатуры, Escape и возврат фокуса, busy/error,
  недоступность backdrop/Escape во время запроса и отсутствие axe violations.
  Короткий текст сохраняет цикл двух кнопок; описание входит в Tab-порядок
  только при overflow, включая смену высоты 400 → 1600 → 400.
- **Итог ревью.** Code Quality Guard и UI Design Guard: APPROVE после повторной
  проверки. Целевой прогон — 9 E2E, 515 unit, lint/format/build успешно.
  Итоговый полный Admin suite после исправления — 863 E2E успешно.
  Снимки и trace: `frontend/admin/.tmp/confirm-final-guard/`.
  Проверен Chromium; остальные браузеры и ручная проверка screen reader не выполнялись.

### Products Admin design QA — 2026-10-16

Final verification: 2026-10-19. Scope: the products workspace and its shared
popover extension.

#### Comparison target and evidence

- Source visual truth:
  `C:/Users/dkargopolov/.codex/generated_images/01a144cf-d558-7392-8252-a2f2fbda04e5/exec-7220bbcc-fcf6-4493-aefe-0f4fe177dc15.png`.
- Implementation: `http://localhost:5173/products`, real authenticated API;
  production interaction checks: `http://127.0.0.1:4183/products`.
- Screenshot:
  `frontend/admin/.tmp/products-redesign/real-open-1440.png`.
- CSS viewport: 1440 × 1024; source raster 1487 × 1058; browser export
  1425 × 1013. Both aspect-preserving normalized to fit 1440 × 1024 for
  comparison; no pixel-exact raster assertion is made across export sizes.
- State: filters expanded, category «Керамогранит», sale=false, activity=all,
  sort=created_at/desc, sorting menu open. Source data are illustrative;
  implementation uses actual rows and facet totals.
- Full-view combined evidence:
  `frontend/admin/.tmp/products-redesign/comparison-1440.png`.
- Focused controls/menu comparison:
  `frontend/admin/.tmp/products-redesign/comparison-controls.png`.
- Responsive/axe evidence: `.tmp/products-redesign/open-{320,640,768,1024,1280,1440}.png`.

#### Findings and required fidelity surfaces

- Fonts/typography: existing Nunito/Poppins, weights and text tokens preserved.
  Generated mock's darker text was not substituted for approved tokens.
  Full real Russian product names wrap without truncation.
- Spacing/layout: same search → expanded inline filters → removable conditions
  → activity/results/sort → table hierarchy. Controls retain approved sizes;
  seven table columns, full-bleed table, centered 1280 px controls. No page
  overflow at checked widths; table scroll stays local below its minimum.
- Colors/tokens: white, existing blue accent, gray surfaces and semantic
  statuses preserved. No palette or global typography change.
- Image quality: actual API product media and the existing upload/fallback
  component are used. Demo marble photos from the generated mock are not
  invented as catalogue data. Missing-photo controls remain meaningful.
- Copy/content: mock annotation is omitted from production. Real facet
  counts replace illustrative totals. SKU/article and created/updated dates
  remain available. Three-state sale filtering and four supported sort fields
  retain the current server contract.

#### Comparison and fix history

1. Real desktop and 320–1440 px captures compared with the source. Narrow-cell
   validation found status minimum width and actions too wide for their cells;
   removed unnecessary status minimum and redistributed columns. Fresh wide
   workspace regression passed at 320–2560 px.
2. Independent UI Design Guard accepted visual hierarchy and reported P2
   keyboard focus loss on native-disabled sorting options/trigger, reset and
   portal Tab exit. Options now use guarded aria-disabled; trigger stays
   focusable with aria-busy, reset focuses search, portal leaves after the
   original trigger or returns to it. Red/green E2E reproductions and the
   independent review of the final production build confirm each fix.
3. Delayed sorting followed by newer search reproduced a rollback mismatch.
   Request ownership now guards rollback; regression passed on the final build.
4. Portal row-menu padding was corrected using portal-safe UI utilities;
   reviewer confirmed computed padding 8 px.

No remaining actionable P0/P1/P2. Independent UI Design Guard: accepted.
Expected differences are real product data/media/counts, approved token
typography, page-size pagination and omission of the mock annotation.

#### Implementation checklist and limits

- Category badge word wrapping: local overflow-wrap normal preserves whole
  words and wraps multiword names at spaces. Eight viewport checks confirm
  the standard category remains on one line, including 1035 px. Build/lint/
  format, 159 unit and 21 targeted production E2E pass. Removing the category
  cell max-width lets long unbroken words expand the column within the local
  table scroll area; the stress check verifies no badge/cell/page overflow.
  Independent UI Design Guard accepted single/multiword names at 320/1035/
  1440 px. Whole long words can widen the category column; neighboring cells
  may wrap more, without intersections or lost content.

- Browser comment fix for the All option: both product segmented controls
  keep the first option unshrunk and on one line. Eight viewport checks now
  include 1035 px and measure the text height. Build/lint/format, 159 unit and
  20 targeted production E2E pass, including gaps and large-count stress.
  Independent UI Design Guard accepted: All text stays at one line on
  320/1035 px and large-count 1024 px, without page or label overflow.

- Browser comment spacing refinement: all adjacent filter gaps are 16 px;
  bounded content tracks for sale/activity give spare width to both selects.
  Geometry includes 1349 px, fonts/counts are awaited, and large counts at
  1024 px preserve select width. Build/lint/format, 159 unit and targeted E2E
  pass; the 1280 px geometry check repeats 3/3 successfully.
  Independent UI Design Guard accepted: all gaps are 16 px at 1349 px and
  at 1024 px with large counts; selects retain 128 px, with no page overflow.

- Latest owner refinement puts activity fourth in the same centered desktop
  row as category, brand and sale from 1024 px. Smaller screens wrap within
  the panel. Four-control geometry passes at 1024/1280/1440; all 17 targeted
  E2E, 159 unit and build/lint/format checks pass.
  UI Design Guard accepted after fixing auto tracks that squeezed selects at
  1024 px with large counts. Selects keep an 8rem minimum, segmented controls
  use bounded fractional tracks. Additional six-digit-count stress E2E passes;
  independent 1024/1440 captures confirm useful select text and no overflow.

- Owner pagination/filter refinement on 2026-10-19: product list requests
  50 items per page; activity lives in the collapsible filter panel, with
  removable selected conditions still visible outside. Production E2E covers
  51 items across two pages and filter reset to page one. All 17 targeted E2E,
  159 unit, build/lint/format pass.
  Independent UI Design Guard accepted fresh responsive captures, hidden
  panel accessibility and the existing API pagination contract.

- Owner table refinement on 2026-10-19: categories use the existing additional
  badge tone; category/status headers and badges are centered. Actions use
  intrinsic content width. Six viewport geometry/axe checks and all 11 targeted
  production E2E pass; build/lint/format and 159 unit tests pass.
  Independent UI Design Guard accepted long Russian values, two status badges
  and open action menus at narrow/wide sizes: actions stay 98 px, no clipping
  or page overflow; Escape returns focus to the trigger.

- Owner refinement on 2026-10-19 supersedes the source mock's filter layout:
  category, brand and sale share one centered row from 1024 px and have no
  visible labels. Accessible names and a hidden legend remain; narrow screens
  wrap intentionally. Fresh six-width captures and 16 production E2E checks
  verify the refinement, including row geometry and axe.

- Filters/chips/reset, both sort directions, API failure rollback, stale
  request handling, CRUD/export/photo workflows checked by production E2E.
- Keyboard Escape during busy sort, focus return and portal Tab/Shift+Tab
  independently verified. Responsive checks include axe and console/runtime
  guards. Real local filters were also exercised through the in-app browser.
- Full Admin regression results and platform limits are recorded in
  `docs/ADMIN_PRODUCTS_REDESIGN.md`.
- No full manual screen-reader audit or Linux/macOS raster baseline update.
- Final build/lint/format and 159 unit tests passed. Product baseline/actions
  recheck: 6/6. Full Windows Admin E2E: 622/626; the four existing Content
  snapshot mismatches were independently traced to commit `58a155c` and its
  unchanged Windows baselines. They are outside this products design QA and
  remain documented in `docs/ADMIN_PRODUCTS_REDESIGN.md`.

final result: passed

## Страницы и оформление

### Content header sections — design QA

Date: 2026-10-26. Route: `/content?section=appearance&panel=header`.

**final result: passed**

Independent UI Design Guard accepted the implementation with no blocking findings.

#### Evidence

- Selected reference: first displayed concept, `exec-677f5fed-e940-4ee5-9340-2b51290e254a.png` in this chat's generated images.
- Live implementation: `.tmp/content-header-design/final-live-1440.png` and `final-live-full.png`; actual Nuxt preview, not the fixture iframe.
- Combined comparison: `.tmp/content-header-design/comparison.png` and `comparison-inspector.png`.
- Responsive pending-file evidence: appearance E2E captures at 320/640/768/1024/1280/1440 CSS px. API fixtures are used for these interaction/accessibility checks, not as proof of real Nuxt rendering.

#### Findings and resolution

- Initial compact thumbnail clipped the empty-image caption. Reused `UiImagePreview`'s existing compact mode, which keeps the fallback accessible with visually hidden text. Fresh live capture confirms the fix.
- At the narrow desktop inspector, reduced only the opt-in thumbnail size to make room for the approved dropzone. Default image-editor consumers retain their existing size.
- Three clear sections, approved gray headers/white bodies and existing tokens match the selected direction. Real empty logo and six menu items replace illustrative mock content. The existing preview/inspector proportions, readable field labels, non-collapsing sections and ordinary page scrolling are intentional constraints, not defects.

#### Fidelity and interaction checks

- Typography: existing Nunito/Poppins and UI-kit type scale retained.
- Spacing/layout rhythm: existing `UiCard`, shared control spacing and three-zone layout; no new shell or global styles.
- Colors/tokens: approved palette retained without contrast-driven replacement.
- Image quality: actual Nuxt assets preserved; selected-logo thumbnail uses contain and honest fallback. No fabricated logo.
- Copy/content: actual settings retained, contacts source clearly identified, descriptive names for icon actions.
- Accessibility: named sections, labels, keyboard controls, image fallback and restored dropzone focus on cancellation. Automated responsive/axe coverage includes the narrow desktop inspector.
- Permissions/guards: `media.manage` still gates select/remove/upload; content editors retain read-only preview. Existing pending/uploading and draft/publish boundaries remain.

No remaining actionable P0/P1/P2 findings.

#### 2026-10-26 — тот же паттерн для подвала

**final result: passed**

По указанию владельца footer-редактор разделён на четыре секции `UiCard`:
слоган, ссылки «Исследовать», текстовый блок и нижняя строка. Использованы
те же approved tokens, typography, интервалы и кнопки списка, что в шапке.
Общие primitives/layout, медиа, API и guards не менялись.

Evidence: `.tmp/footer-sections/before.png`, `after-1440.png` (реальный Nuxt),
`e2e/**/appearance-footer-{320,640,768,1024,1280}.png` (responsive controls).
Независимый UI Design Guard просмотрел diff и снимки: accepted, blocking findings нет.
Appearance E2E/axe 16/16 и unit 245/245 PASS; live CRUD ссылки проверен с восстановлением
исходных значений без сохранения/публикации. Новых визуальных дефектов не выявлено.

#### 2026-10-26 — автоматическая подпись слева в подвале

**final result: passed**

Вместо поля «Слева» — обычный текст и пояснение об автоматическом годе по
часовому поясу сайта. Значение формирует backend по APP_TIMEZONE; Nuxt и Admin
получают одну строку, часы посетителя не участвуют. Утверждённые стили сохранены.

Независимый UI Design Guard: accepted, блокирующих замечаний нет. Просмотрены
`.tmp/footer-copyright/admin-live.png`, `admin-full.png` и responsive screenshots
320/640/768/1024/1280 px в `e2e-final/`. Подпись и подсказка читаются и переносятся.
E2E 16/16 PASS, включая отсутствие редактируемого поля и readonly-свойства в PATCH;
публичный сайт и настоящий Nuxt-preview показывают «© 2026 AgatCeramic».
Backend и PostgreSQL проверки подтверждают смену года по настроенному часовому поясу
и сохранность raw данных; отдельная проверка редактора защищает локальные черновики.

#### 2026-10-26 — секции вкладки «Страницы»

**final result: passed**

По указанию владельца стиль шапки/подвала применён к вкладкам «Блоки», «Настройки»
и SEO редактора главной и обычных страниц. Использованы UiCard и существующие tokens;
шрифты, цвета, трёхзонный layout и закреплённые действия сохранены.

Независимый UI Design Guard просмотрел diff, live captures 1440 px и responsive
evidence 320/640/768/1024/1280 px: accepted. Первый axe finding — дублирующее имя
landmark редактора и карточки — исправлен отдельным aria-label внешнего редактора.
Повторный профильный прогон: 37/37 PASS, 0 unexpected.

Evidence: `.tmp/pages-sections/blocks-live-1440.png`, `settings-live-1440.png`,
`seo-top-live-1440.png`, `seo-bottom-live-1440.png`, `home-materials-live-1440.png`,
`e2e-final.json` и responsive screenshots в `e2e-final/`. Настоящий Nuxt показан
в live captures; tests используют fixture preview.

Состояния файлов и локальных правок сохраняются при переключении вкладок, guards
и публикация проверены E2E. Меню выбора вынесены в portal, поля не обрезаются.
Прежние динамические данные и изображения сайта сохранены. Открытые P1/P2 отсутствуют.

#### 2026-10-27 — компактные формы вкладки «Страницы»

**final result: passed**

Уточнение владельца исправляет недостаточную глубину предыдущего секционного
оформления: изображения материалов, блока «О проекте», SEO и баннера в контексте
страницы используют готовый MediaImageEditor compact. Один preview 80×80,
штатный UiFileDropzone, увеличение, источник фото и связанные поля. Исходный
адрес раскрывается отдельно. Короткие описания используют UiTextarea compact;
default и палитра UI-kit сохранены, образец добавлен на /ui-kit.

Независимый UI Design Guard: accepted после проверки diff, live materials/SEO,
списка слайдов, banner dialog/viewer, UI-kit и responsive 320/640/768/1024/1280.
Убраны новые рамки вложенных поверхностей и переключатель без эффекта при
отсутствии предыдущего media id. Реальные фото /images/... разрешаются с origin
клиентского сайта; выбранный недоступный файл не заменяется другим изображением.

Build/lint/format, 249 unit — PASS. Полный Admin E2E/visual: 679 PASS,
один timeout SEO responsive при 4 workers. Этот сценарий отдельно PASS с одним
worker, теми же assertions и default timeout, за 18,9 s общего прогона.
Все strict visual baseline прошли без обновления; исходный timeout сохранён.
Evidence и полный список файлов: [отчёт](docs/PAGES_COMPACT_FORMS_2026-10-27.md),
`.tmp/pages-compact/full-e2e.json`, `seo-rerun.json`, live screenshots.

### Вступление перед нижним слайдером «О нас» — 2026-11-10

Причина: ContentPageBody скрывал PageIntro при любом enabled hero, включая
слайдер после текста. Исправлено определение первого включённого блока;
заголовок нижнего слайдера и его empty state — H2 при сохранённом H1 вступления.
HomeHero по умолчанию сохраняет H1 и прежний вид главной/ведущего баннера.
Admin использует такое же правило и пояснение; CMS-данные не редактировались.

Доказательства: `.tmp/about-intro-qa/about-desktop.png`, `about-mobile.png`.
Реальная страница проверена в IAB: панорамный about-wide.webp загружен,
один H1, нижний slider H2, 320px без overflow. Палитра, фон, типографика
и существующие блоки сохранены. Независимый UI Design Guard: без P0/P1/P2.
Client35 E2E (public/preview, slider, баннеры, клавиатура, axe), Admin3 E2E
(upload/publish/reset и правило первого включённого блока), обе сборки PASS.

final result: passed

### Панорамные фоны и информационные страницы — 2026-11-10

По запросу владельца сгенерированы девять новых самостоятельных панорамных
натюрмортов 3:1, а не обрезаны прежние изображения. Встроенный ImageGen,
нативные оригиналы 2172×724, финальные WebP 2400×800. Слева спокойная область
под текст, справа тематические материалы; единый тёплый фон и мягкий свет.

Актуальные доказательства: `.tmp/wide-backgrounds-qa/asset-sheet.jpg`,
`catalog.png`, `delivery.png`, `payment.png`, `designers.png`,
`designers-mobile.png`, `asset-metadata.json`.

Независимый UI Design Guard проверил все изображения, реальные новые страницы
и 320px mobile: монолитный фон, читаемый текст, отсутствие прямоугольных
вставленных краёв и переполнения. Палитра/Inter/общий PageIntro сохранены.
Сюжеты оплаты и доставки не обещают неутверждённые способы, цены или сроки.
Новые страницы имеют обычные блоки CMS и безопасное начальное содержание;
индексация выключена до его детализации. Существующий контент не перезаписан.

Client typecheck/format/production build и 20 E2E (SSR, preview, 320–3840px,
axe, fallback) PASS. Backend 36 tests/495 assertions, Pint/PHPStan PASS.
Отдельная проверка миграции InformationPagesTest 3 tests/30 assertions PASS.
Нерешённых P0/P1/P2 замечаний нет.

final result: passed

### TASK-C006 — визуальная проверка «Контента» и общего оформления

Дата: 2026-10-17. Источник — выбранный владельцем третий макет «Инспектор».

#### Сравнение

Исходный макет и итоговый screenshot настоящего Nuxt-preview просмотрены совместно.
Итоговые evidence: `frontend/admin/.tmp/content-redesign/home-pages-1920.png`,
`about-pages-1920.png`, `home-appearance-1920.png` (1920×1080).
Адаптивные evidence: `frontend/admin/.tmp/a061-visual/` и `.tmp/a061-nuxt/`.
Данные/сессия в этих captures тестовые; iframe рендерит настоящий Nuxt, а не HTML-заглушку.

- Типографика: сохранены Nunito/Poppins и действующие размеры/gray-500 из UI-kit.
- Компоновка: рабочая область без max-width; список 240 px, инспектор по центру,
  preview около 50% на широких экранах. Вкладки и общая строка действий соответствуют макету.
- Цвета/tokens: сохранена утверждённая палитра, синий акцент и белые поверхности.
- Изображения: реальные изображения и компоненты клиентского сайта внутри iframe;
  иллюстративные фото и storefront из макета не подменяют существующий Nuxt-дизайн.
- Контент: типизированные блоки, title/slug/body, SEO главной, разделы оформления.
  Поля соответствуют существующему API. Публикация отделена от сохранения.
- Состояния: pending-файлы сохраняются между вкладками, загрузки блокируют небезопасные переходы;
  проверены loading/error/retry/empty, disabled, клавиатура и focus.
- Адаптивность: 320/640/768/1024/1280/1440/1920/2560 px; нет page overflow.

Уточнение шапки по Browser annotations: nav/title/status/actions объединены в один
ряд в общем контейнере 1280 px. Нижняя сетка остаётся full-width. Дополнительный live
capture — `frontend/admin/.tmp/content-redesign/toolbar-container-live.png`.

#### Ожидаемые отличия от эскиза

Макет определяет структуру редактора. Действующая верхняя глобальная шапка,
зафиксированные оттенки текста, реальные поля выбранного блока и публичный сайт сохранены.
SEO остальных страниц пока недоступно и отмечено явно. Дополнительные функции из изображения
не добавлялись. Самостоятельный `UiTabs` обоснован семантикой tablist/tabpanel;
существующий `UiSegmentedControl` остаётся native radio.

#### Независимое ревью

UI Design Guard проверил diff, выбранный макет и новые captures.
Блокирующих P1/P2 не найдено. Четыре изменённых macOS baseline `/content`
(default/loading/empty/error) визуально утверждены.

#### Проверки

Build/typecheck, lint, форматирование, 158 unit-тестов, функциональные проверки редактора,
адаптивные проверки общих контейнеров и 24 real-Nuxt preview проверки пройдены.
Общий E2E-прогон и сведения о существующих расхождениях visual baseline описаны в
`docs/ADMIN_CONTENT_REDESIGN.md`. API/backend/client-код, миграции и зависимости не менялись.
Linux/Windows baseline этой задачей не обновлялись.

final result: passed

#### Follow-up: selected full-width HTML — 2026-11-10

This iteration replaces the former inset/contain introduction with the owner's
selected full-width background composition. The temporary HTML mockups and
their comparison artifacts were subsequently removed at the owner's request.

Implementation captures in `.tmp/page-intro-fullwidth-qa/`:
`live-catalog.png`, `live-mobile.png`, `live-ultrawide.png`.
The completed comparison used matching1082 CSS px hero captures; source
top118px and implementation top120px accounted for the existing shell difference.

Typography, warm palette and text hierarchy match the approved HTML. Image
fills the complete banner with cover; no image-side container or mask remains.
Horizontal veil and bottom fade match at normal widths. At>=1900px the98%
text-safe veil covers the centered570px copy region, keeping the subtitle away
from the transparent region even on3840px screens. Mobile keeps the text above
the background instead of stacking the image underneath. The existing shell,
lower catalog, draft flow and image fallback are preserved.

Client geometry E2E covers320–3840px; public/preview accessibility and Admin
upload/reset/focus/axe checks pass. Independent UI Design Guard inspected the
same-size comparison, mobile, ultrawide and final CSS: no P0/P1/P2 findings.

final result: passed

### Page introduction design QA — 2026-11-10

Visual target: first selected generated mock `exec-0ef63cac-8ae7-4298-abb2-11b4d67f7699.png`.

Implementation captures: `.tmp/page-intro-qa/catalog-desktop.png`,
`catalog-mobile.png`. The temporary comparison artifact was removed with the
mockups. The completed comparison used 1082×871 CSS pixels at 1× density. Source mock
1398×1125 scaled proportionally to the matching viewport; browser chrome absent.
Admin Settings captures inspected by independent UI Design Guard at 320/1280;
production E2E covers all five required widths.

#### Findings resolved

- P2: standard illustration had a visible rectangular background seam. Standard
  assets now receive a shallow edge mask; uploaded photos retain complete edges.
- P2: first media-library selection remounted the uploader and lost keyboard
  focus. Removed the conditional key, retained per-page remount isolation.
- P2: reset removed the focused button. Focus now returns to the surviving
  standard-image checkbox; keyboard assertions cover selection and reset.

#### Fidelity surfaces

- Typography: existing Inter 400/500, tracked eyebrow, 38–64px H1, readable 15px
  supporting copy. Single H1 on public and draft pages.
- Layout: title left and tactile material samples right; mobile stacks text
  before art. Fixed image slot, contain, no overflow at required widths.
- Colors: existing #F2F1EE background and ink/muted/line tokens unchanged.
- Image fidelity: six individually generated realistic ceramic still lifes;
  optimized 1200×800 WebP, 57–83KB each. No image substitutes drawn in code.
  Uploaded images are not cropped or masked. Image error handles pre-hydration
  failures and restores default art with a stable slot.
- Copy: existing page title and shell kept; short editorial page-specific
  descriptions accompany the new art. No invented addresses, offers or projects.

Existing lower-catalog section spacing differs slightly from the mock; accepted
as P3 because the surrounding catalog is outside the introduction change.
Actual Admin login requires an employee session; upload/publish UI verified with
the production Admin E2E against isolated test fixtures, not a real content edit.

Independent UI Design Guard: passed; no unresolved P0/P1/P2 findings.

final result: passed

## Каталог и страницы брендов

### Обложка бренда и компактное вступление — 2026-12-22

Проверены два согласованных состояния `/brand/kerama-marazzi`. На локальной
витрине у бренда нет обложки. В проверочной сборке фото коллекции «Аллея»
передавалось как обложка в тестовом ответе API без записи в базу. Для логотипа,
названия и описания использованы данные локального каталога.

**Сравнение с макетами.** В каталоге сгенерированных изображений сеанса
`01a29ca4-fe96-7591-9fb6-5a639f8aa96c` использованы два исходника.
Снимки и сравнения ниже находятся в локальной папке `.tmp/brand-cover-client/`.
В окне Chromium 1280 × 1000 CSS px при DPR 1 секция занимает 1265 px
по ширине с учётом места под полосу прокрутки. Макеты приведены к ширине
секции с сохранением пропорций. Сверялись вся секция и отдельно логотип.

| Состояние | Макет | Снимок | Сравнение |
| --- | --- | --- | --- |
| С обложкой | `exec-faac9b8a-73f4-4e7a-b480-e34505c14c28.png`, 1993 × 789 → 1265 × 501 | `cover-1280.png`, 1265 × 501 | `cover-comparison.png` |
| Без обложки | `exec-63d0b4bd-c18e-4f1a-8f18-3f3bb84f712b.png`, 2172 × 724 → 1265 × 422 | `compact-1280.png`, 1265 × 402 | `compact-comparison.png` |

**Результаты.** В первом сравнении компактная секция занимала 316 px
(`compact-comparison-before.png`). Уточнены отступы, кегль описания на широком
экране и высота разделителя. В повторной проверке обе колонки совпадают
с расположением на макете. Разница высоты в 20 px сохраняет естественные
переносы текста в Inter. У широкой картинки в проверочном примере белые поля
были неравномерными. После ограничения ширины изображения до 160 px
оба боковых поля равны 14 px. Логотип 1024 × 188 отображается целиком
при размере 160 × 29,375 CSS px. У маленького тестового изображения размеры
совпадают с исходными.

Проверены ширины 320, 390, 640, 768, 900, 901, 1024, 1280 и 1920 px.
Переполнения и ошибок гидратации нет. Отдельно проверены недоступность
каждой картинки, отсутствие обеих, длинное описание, смена бренда,
алфавит и фильтры, страницы коллекций и карточки товара. После явного
импорта обработчика ошибок картинок и перезапуска локального Nuxt открыты
Kerama Marazzi и Litokol. Обе страницы загрузились без ошибок консоли.

В Admin проверены `.tmp/brand-cover-admin/brand-{320,640,768,1024,1280}.png`,
просмотр изображения, закрытие с клавиатуры, загрузка, снятие и выбор
из медиатеки. У информационной подсказки внизу диалога сохранена
утверждённая палитра и известное исключение контраста 2,59:1
из `frontend/admin/e2e/contracts/approvedContrast.ts`.
Повторное независимое ревью UI Design Guard завершилось без блокирующих замечаний.

final result: passed

### Каталог бренда: выбранный первый вариант — 2026-11-17 (заменён новым уточнением)

Source visual truth:
`C:/Users/dkargopolov/.codex/generated_images/01a1e8d6-9efb-7552-8d6c-17de57657f5d/exec-70dcd647-9ccf-478e-a3a8-7043d4d3b099.png`.
Implementation: `.tmp/catalog-brand-scope-final.jpg`, реальная страница
`http://localhost:3000/catalog?brand=kerama-marazzi&category=keramogranit#catalog-products`.

Source: 1487×1058 px. Browser CSS viewport: 1487×1058, density 1.
Screenshot: 1472×1047 px (browser capture с вычетом краёв/scrollbar).
Не растягивались изображения и не сравнивались различия от полосы прокрутки.
Состояние одинаковое: выбран Kerama Marazzi + Керамогранит, 4 товара,
меню закрыто, основной banner выше viewport. Источник и последний screenshot
открыты вместе в одном comparison input; дополнительно независимый UI Guard
просмотрел responsive captures 320/640/768/1024/1280.

#### Findings и fidelity surfaces

- **Typography:** сохранён утверждённый Inter и существующие sizes/weights
  controls; контекст бренда и заголовок категории имеют ясную иерархию.
- **Spacing/layout:** две строки навигации, контекст, sidebar и 3 колонки
  воспроизводят выбранную структуру. Сохранены общий максимальный контейнер
  и общие UiButton, поэтому поля, margins и chips не копируют растровые
  размеры эскиза. Это ограничение утверждённого UI-kit, а не новая палитра.
- **Colors/tokens:** тёплый фон, ink/muted/line и чёрные действия используют
  прежние tokens; произвольных цветов/теней не добавлено.
- **Images:** настоящие API-фото и общая ProductCardList сохранены, материал
  не заменён нарисованными placeholders или генерациями из концепта.
- **Copy/content:** категории и 5/4/1 — реальные данные. Сохранены реальные
  характеристики и цена 2 342,00 ₽ вместо неточной цены 2 340,00 ₽ в эскизе.
  Доступны отдельное снятие бренда/категории и выход в каталог.

Навигация, controls, chips и текст читаются на полноразмерном сравнении;
дополнительный обрезанный region не требуется. Карточки и их геометрия
проверены прежними card-standard E2E. Точное совпадение отдельных пикселей
эскиза не заявляется: в production сохранены утверждённые shared primitives.

#### Comparison history

1. Независимый Guard обнаружил P2: отменённый mobile draft попадал в desktop.
   Исправлено восстановление действующего выбора после leave; отдельный тест
   сначала FAIL, затем PASS в финальном наборе.
2. Guard обнаружил P2 Label in Name у chips. Полная видимая подпись теперь
   входит в accessible name; тесты обновлены и прошли RED → GREEN.
3. Ручной просмотр реального меню выявил закрытие «Сменить бренд» из-за
   forced scroll. Прокрутка удалена, regression прошёл RED → GREEN.
   Финальная реальная проверка: K раскрыт, доступны Kaldewei/Kerama Marazzi;
   Escape закрыл меню и вернул фокус букве.
4. Последний screenshot снят после исправлений, повторно сравнен с источником:
   actionable P0/P1/P2 не осталось.

Primary interactions, responsive/keyboard/axe/SSR/hydration и preview проверены
в 44/44 E2E. Ошибок страницы/hydration в соответствующих проверках нет.
Временный viewport сброшен; реальный каталог оставлен открытым в IAB.
Публикации и коммита нет. Подробные проверки: `docs/CATALOG_BRAND_SCOPE_2026-11-17.md`.

final result: passed

### Страницы брендов: уточнение владельца — 2026-11-18

Source of truth: два новых пользовательских screenshot/comment в текущем
обсуждении и `docs/superpowers/specs/2026-11-17-brand-pages-design.md`.
Предыдущий сгенерированный референс отвергнут и не использовался как критерий.

Implementation: `/catalog` и `/brand/kerama-marazzi` с реальными данными
проверены в IAB; текущие автоматические скриншоты:
`.tmp/client-e2e/brand-pages-catalog-and-br-893fe-spacing-and-centered-groups/brand-layout-{320,640,768,1024,1280}.png`
и `catalog-layout-{320,640,768,1024,1280}.png` в той же папке. Они используют
изолированные Atlas fixtures, не меняют production данные. Реальный каталог:
`.tmp/brand-pages-catalog-final.jpg`.

Viewport: пять указанных CSS ширин, высота 900 px, deviceScaleFactor 1;
тестовые full-page captures не растягивались. Проверялось поведение нового
словесного требования, а не pixel-копирование отвергнутого raster-эскиза.

#### Fidelity surfaces и взаимодействия

- Typography: прежний Inter, токены и H1; длинные строки переносятся.
- Layout: оба меню центрированы, 55 px от конца intro до алфавита измерены
  тестом; нет контекстной плашки и повторного заголовка. Sidebar/cards/sticky
  и мобильный drawer сохраняют архитектуру каталога.
- Colors: прежние утверждённые tokens без произвольных замен.
- Images: сохранённое изображение бренда показано целиком, contain; null/
  broken не подменяются общим баннером. В рабочей Kerama-карточке это логотип.
- Copy/content: имя и описание из Brand, HTML не исполняется; пустое описание
  не генерируется. Меню брендов глобальное, категории ограничены брендом пути.

Независимый Guard просмотрел пять captures, код и маршруты. Найденный P2:
выключенный бренд в select вёл на новый 404. Отдельный regression дал FAIL,
active-only варианты исправили его без скрытия товаров общего каталога.
P3 активной буквы исправлен использованием route slug. Дополнительные
503→retry, broken image, длинное описание/HTML и mobile cancel проверены.

Все 75 итоговых browser tests прошли; axe/keyboard/SSR/hydration входят в
затронутые наборы. После продолжения нативный browser-control недоступен;
результат подтверждён существующей ручной проверкой и финальным Playwright
прогоном, без заявления о новом ручном просмотре. Actionable P0/P1/P2 нет.
Подробности и ограничения аудита: `docs/BRAND_PAGES_2026-11-18.md`.

final result: passed
