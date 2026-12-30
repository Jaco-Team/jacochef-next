// Локальная копия правил из test-app-new для текстовых блоков без шапки и каталога.
export const pagePreviewStyles = `
  body {
    margin: 0;
    padding: clamp(16px, 2vw, 36px) 0;
    background: #fff;
    --inter-font: "Roboto", "Helvetica Neue", Helvetica, Arial, sans-serif;
    font-family: var(--inter-font);
  }

  .empty { margin: 2rem auto; color: #777; font-size: 15px; text-align: center; }
  :where(a[data-preview-link]) { color: LinkText; text-decoration: underline; }

  /* home/deliveryTitle.scss и home/preFooterText.scss */
  .homeDeliveryTitle {
    margin: 0 0 1.8vw;
    text-align: center;
    color: #666;
    font-size: 1.041667vw;
    font-weight: 400;
    line-height: 1;
  }
  .homePreFooterText {
    --spacing: 1.25vw;
    --list-indent: 1.25vw;
    --collapsed-height: 6.927083vw;
    --toggle-gap: 0.416667vw;
    --icon: 0.729167vw;
    margin: 0 4.512635vw;
    padding: 1.25vw;
    border-radius: 1.197917vw;
    background: #f2f2f2;
    color: #333;
    font-size: 0.833333vw;
    line-height: 1;
  }
  .homePreFooterText__content { overflow: hidden; }
  .homePreFooterText__content.isCollapsed { max-height: var(--collapsed-height); }
  .homePreFooterText :is(p, ul, ol) { margin: 0 0 var(--spacing); }
  .homePreFooterText :is(ul, ol) { padding-left: var(--list-indent); }
  .homePreFooterText :is(p, ul, ol, li):last-child { margin-bottom: 0; }
  .homePreFooterText a { color: inherit; text-decoration: none; }
  .homePreFooterText__toggle:not([hidden]) {
    display: inline-flex;
    align-items: center;
    gap: var(--toggle-gap);
    margin-top: var(--spacing);
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .homePreFooterText__toggle::after {
    content: "";
    width: calc(var(--icon) / 2);
    height: calc(var(--icon) / 2);
    border-right: 0.12em solid;
    border-bottom: 0.12em solid;
    transform: translateY(-20%) rotate(45deg);
  }
  .homePreFooterText__toggle.isExpanded::after { transform: translateY(20%) rotate(225deg); }

  /* pageText, jobs.scss и legal.scss */
  .article:not(.city) {
    margin-left: 4.512635vw;
    width: 56.31769vw;
    color: #000;
  }
  .article > h1 { margin: 0; padding-bottom: 15px; line-height: 1.334; }
  .article:not(.city) :is(p, li, span) { font-style: normal; font-weight: 400; }
  @media (min-width: 668px) {
    .article:not(.city) h1, .article:not(.city, .jobs, .legal) h2 {
      width: 100%;
      text-align: start;
      font-style: normal;
      font-weight: 600;
    }
    .article:not(.city, .jobs, .legal) strong { font-style: normal; font-weight: 500; }
    .article:not(.city, .jobs, .legal) a { color: #cc0033; text-decoration: none; }
    .article:not(.city, .jobs, .legal) :is(p, li, span) { line-height: 1.5; }
    .article:not(.city, .jobs, .legal) h2 { padding-top: 0.361011vw; }
    .article:not(.city, .jobs, .legal) img { border-radius: 0.722022vw; }
    .article:is(.jobs, .legal) h1 { text-align: center; }
    .article:is(.jobs, .legal) h2 {
      font-size: 1.3rem !important;
      font-family: var(--inter-font) !important;
      color: rgba(0, 0, 0, 0.8);
    }
  }
  @media (min-width: 991px) {
    .article:not(.city) :is(h1, p, li, span), .article:not(.city, .jobs, .legal) :is(h2, strong) {
      font-family: var(--inter-font) !important;
      color: rgba(0, 0, 0, 0.8);
    }
    .article:not(.city) h1, .article:not(.city, .jobs, .legal) h2 { font-size: 2.707581vw !important; }
    .article:not(.city) :is(p, li, span) { font-size: 1.083032vw !important; }
    .article:not(.city, .jobs, .legal) strong { font-size: 1.444043vw !important; }
  }
  /* Ширина после вычета отступов и колонки «Документы». */
  @media (min-width: 991px) and (max-width: 1100px) {
    .article:not(.city) { width: 54.578274vw; }
  }
  :is(.info, .storage) { overflow-wrap: anywhere; }
  :is(.info, .storage) img { display: block; max-width: 100% !important; height: auto !important; }
  .storage table { border-collapse: collapse; border-spacing: 0; }
  .storage :is(th, td) {
    padding: 0.75rem;
    border: 1px solid #d9d9d9 !important;
    text-align: left;
    vertical-align: top;
  }
  .storage th, .storage tr:first-child td { background: #f7f7f8; font-weight: 600; }

  /* pages/index.module.scss */
  .city { margin: auto; width: min(620px, 100% - 178px); color: #1f2024; text-align: center; }
  .city > h1 { padding-bottom: 20px; font-size: clamp(38px, 5vw, 58px); line-height: 1.04; }
  .city .content { color: #666067; font-size: 19px; line-height: 1.5; }
  .city .content > :first-child { margin-top: 0; }
  .city .content > :last-child { margin-bottom: 0; }

  @media (min-width: 668px) and (max-width: 990px) {
    .homeDeliveryTitle { font-size: 1.311559vw; }
    .homePreFooterText { --icon: 0.545455vw; margin: 0 2.272727vw; border-radius: 1.045455vw; }
    .homePreFooterText li { margin-bottom: 0.416668vw; }
    .homePreFooterText ul { list-style: none; }
    .homePreFooterText ul li { position: relative; padding-left: 0.727273vw; }
    .homePreFooterText ul li::before {
      content: "";
      position: absolute;
      left: 0;
      top: 0.62em;
      width: 0.227273vw;
      height: 0.227273vw;
      background: #333;
      border-radius: 50%;
      transform: translateY(-50%);
    }
    .article:not(.city) {
      margin-left: 3.636364vw;
      width: 55.454545vw;
    }
    .article:not(.city) :is(h1, p, li, span), .article:not(.city, .jobs, .legal) :is(h2, strong) {
      font-family: var(--inter-font);
    }
    .article:not(.city) h1, .article:not(.city, .jobs, .legal) h2 { font-size: 3.409091vw; }
    .article:not(.city) :is(p, li, span) { font-size: 1.363636vw; }
    .article:not(.city, .jobs, .legal) strong { font-size: 1.818182vw; }
    .article:is(.jobs, .legal) h2 { font-size: 1.363636vw !important; }
    .city { width: min(620px, 100% - 166px); }
    .city > h1 { font-size: 48px; }
  }
  @media (min-width: 668px) and (max-width: 800px) {
    .article:is(.jobs, .legal) h2 { font-size: 12px !important; }
  }

  @media (max-width: 667px) {
    .homeDeliveryTitle { margin-bottom: 3.418803vw; font-size: max(13px, 3.333333vw); }
    .homePreFooterText {
      --spacing: 2.5vw;
      --list-indent: 5vw;
      --collapsed-height: 65.625vw;
      --toggle-gap: 2.5vw;
      --icon: 3.125vw;
      margin: 0 3.4375vw;
      padding: 5vw;
      border-radius: 2.5vw;
      font-size: max(13px, 3.75vw);
      line-height: 1.2;
    }
    .homePreFooterText li { margin-bottom: var(--spacing); }
    .article:not(.city) {
      margin: 0 8.547009vw;
      width: auto;
    }
    .article:not(.city) :is(h1, p, li, span, strong) {
      font-family: var(--inter-font) !important;
      font-size: max(13px, 3.418803vw) !important;
      font-style: normal;
      color: rgba(0, 0, 0, 0.8);
    }
    .article:not(.city) h1 {
      font-size: max(13px, 6.410256vw) !important;
      font-weight: 700;
      text-align: left;
      line-height: normal;
    }
    .article:not(.city) p:first-child { margin: 5.128205vw 0 3.418803vw; text-align: left !important; }
    .article:not(.city) strong { font-weight: 500; }
    .article:not(.city) :is(p, li, span) strong { font-size: max(13px, 4.273504vw) !important; }
    .article:not(.city) a { display: table; line-height: 2rem; font-weight: bold; color: #cc0033; text-decoration: none; }
    .city { width: calc(100% - 74px); }
    .city > h1 { font-size: 36px; padding-bottom: 16px; }
    .city .content { font-size: 16px; }
  }
`;
