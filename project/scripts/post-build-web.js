const fs = require('fs');
const path = require('path');

// 1. Ensure logo sync runs first
try {
  require('./sync-logo.js');
} catch (err) {
  console.warn('⚠️ Warning in sync-logo:', err.message);
}

const distDir = path.resolve(__dirname, '..', 'dist');
const distIndexPath = path.resolve(distDir, 'index.html');
const assetsImagesDir = path.resolve(__dirname, '..', 'assets', 'images');

if (fs.existsSync(distDir)) {
  const distAssetsDir = path.resolve(distDir, 'assets', 'images');
  if (!fs.existsSync(distAssetsDir)) {
    fs.mkdirSync(distAssetsDir, { recursive: true });
  }

  // Copy brand assets to dist/
  const filesToCopy = [
    'astra-mark.svg',
    'astra-logo-for-light-bg.svg',
    'astra-logo-for-dark-bg.svg',
    'favicon.ico',
    'favicon.png',
    'icon-192.png',
    'icon-512.png',
    'icon.png',
  ];

  for (const file of filesToCopy) {
    const src = path.join(assetsImagesDir, file);
    if (fs.existsSync(src)) {
      try {
        fs.copyFileSync(src, path.join(distDir, file));
        fs.copyFileSync(src, path.join(distAssetsDir, file));
      } catch (err) {
        console.warn(`Warning copying ${file} to dist:`, err.message);
      }
    }
  }

  // Copy favicon.png as favicon.ico as well
  const faviconSrc = path.join(assetsImagesDir, 'favicon.png');
  if (fs.existsSync(faviconSrc)) {
    try {
      fs.copyFileSync(faviconSrc, path.join(distDir, 'favicon.ico'));
    } catch (e) {}
  }

  // Write PWA manifest.json
  const manifest = {
    name: 'Astra Exam AI',
    short_name: 'Astra AI',
    description: 'All-in-one AI-driven preparation platform for competitive teaching exams.',
    start_url: '/',
    display: 'standalone',
    background_color: '#101c18',
    theme_color: '#f2c94c',
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any maskable',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any maskable',
      },
      {
        src: '/astra-mark.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
  };

  try {
    fs.writeFileSync(path.join(distDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
    console.log('✅ Generated PWA manifest.json in dist/');
  } catch (err) {
    console.warn('Warning writing manifest.json:', err.message);
  }

  console.log('✅ Astra brand assets & icons copied to dist/ and dist/assets/images/');
}

if (fs.existsSync(distIndexPath)) {
  let html = fs.readFileSync(distIndexPath, 'utf8');

  // Replace any existing <title>...</title>
  html = html.replace(/<title>.*?<\/title>/gi, '');

  // Clean existing icons and theme-color
  html = html.replace(/<link[^>]+rel=["'](?:icon|shortcut icon|apple-touch-icon|manifest)["'][^>]*>/gi, '');
  html = html.replace(/<meta[^>]+name=["']theme-color["'][^>]*>/gi, '');

  // Ensure viewport meta uses viewport-fit=cover for mobile notch/bottom-bar safe areas
  html = html.replace(
    /<meta\s+name=["']viewport["'][^>]*>/i,
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />'
  );

  // Meta tags, Favicon links & mobile dvh/overflow CSS to inject
  const headElements = `  <title>Astra Exam AI • Teacher & Principal Exam Prep</title>
    <style id="astra-mobile-viewport-fix">
      html, body, #root {
        width: 100%;
        max-width: 100vw;
        height: 100vh;
        height: 100dvh;
        overflow-x: hidden;
        overscroll-behavior-y: none;
      }
    </style>
    <link rel="icon" type="image/svg+xml" href="/astra-mark.svg" />
    <link rel="icon" type="image/png" sizes="48x48" href="/favicon.png" />
    <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
    <link rel="icon" href="/favicon.ico" sizes="any" />
    <link rel="shortcut icon" href="/favicon.ico" />
    <link rel="apple-touch-icon" href="/icon-192.png" />
    <link rel="manifest" href="/manifest.json" />
    <meta name="description" content="Astra Exam AI is your all-in-one AI-driven preparation platform for competitive exams. Practice UPSC & UP Principal full mocks, analyze weaknesses, and master your syllabus." />
    <meta name="keywords" content="Astra Exam AI, UPSC Principal, UP Principal, UPPSC, DSSSB TGT, DSSSB PGT, competitive exams, mock tests, AI tutor, exam preparation" />
    <meta name="author" content="Eryza Labs" />
    <meta name="theme-color" content="#f2c94c" />

    <!-- Open Graph / Facebook -->
    <meta property="og:type" content="website" />
    <meta property="og:title" content="Astra Exam AI • Teacher & Principal Exam Prep" />
    <meta property="og:description" content="Master competitive exams with AI-powered mock tests, performance analytics, and personalized learning." />
    <meta property="og:url" content="https://astra.eryzalabs.cloud" />
    <meta property="og:site_name" content="Astra Exam AI" />
    <meta property="og:image" content="/icon-512.png" />

    <!-- Twitter -->
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="Astra Exam AI • Teacher & Principal Exam Prep" />
    <meta name="twitter:description" content="Master competitive exams with AI-powered mock tests, performance analytics, and personalized learning." />
    <meta name="twitter:image" content="/icon-512.png" />
`;

  html = html.replace('</head>', `${headElements}  </head>`);

  fs.writeFileSync(distIndexPath, html, 'utf8');
  console.log('✅ Successfully updated Astra Exam AI title, favicon links, and meta tags in dist/index.html');

  // Generate static crawlable HTML landing pages for core exam routes
  const SITE_ORIGIN = 'https://astra.eryzalabs.cloud';
  const EXAM_SEO_PAGES = [
    {
      slug: 'upsc',
      title: 'UPSC Principal Mock Tests & PYQs (CCS, GFR, NEP 2020) | Astra Exam AI',
      description:
        'Prepare for the UPSC Principal Examination with focused CBT mock tests covering school administration, CCS Conduct & Leave Rules, GFR 2017, RTE, and NEP 2020.',
      h1: 'UPSC Principal Mock Tests & Previous Year Papers',
      summary:
        'Practice full-length CBT mock tests and topic-wise drills covering CCS Conduct Rules 1964, CCS Leave Rules 1972, GFR 2017, DSEA 1973, RTE Act, and NEP 2020 with bilingual English/Hindi explanations.',
    },
    {
      slug: 'uppsc',
      title: 'UPPSC / UP Principal Mock Tests & Practice Series | Astra Exam AI',
      description:
        'Prepare for UP Principal & UPPSC Principal exams with bilingual full-length CBT mocks, education policy tests, and school administration practice sets.',
      h1: 'UP Principal (UPPSC) Mock Tests & Practice Sets',
      summary:
        'Focused CBT mock tests and topic-wise practice covering educational leadership, service regulations, NEP 2020, and school administration.',
    },
    {
      slug: 'tgt',
      title: 'DSSSB TGT Previous Year Papers & Mock Tests | Astra Exam AI',
      description:
        'Practice DSSSB TGT Previous-Year Papers and Full-Length CBT Mock Tests with bilingual English and Hindi explanations across TGT subjects.',
      h1: 'DSSSB TGT Previous-Year Papers & CBT Mock Tests',
      summary:
        'Attempt authentic DSSSB TGT previous-year solved papers and subject-specific mock tests with instant analytics and bilingual explanations.',
    },
    {
      slug: 'pgt',
      title: 'DSSSB PGT Subject Mock Tests & Solved Papers | Astra Exam AI',
      description:
        'Strengthen your DSSSB PGT preparation with subject-specific tests, previous-year solved papers, and detailed bilingual explanations.',
      h1: 'DSSSB PGT Subject-Wise Mock Tests & Previous Year Papers',
      summary:
        'Practice official DSSSB PGT previous-year papers and subject tests with topic-level accuracy analytics and bilingual explanations.',
    },
  ];

  for (const page of EXAM_SEO_PAGES) {
    const pageUrl = `${SITE_ORIGIN}/exam/${page.slug}`;
    const breadcrumbLd = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_ORIGIN },
        { '@type': 'ListItem', position: 2, name: page.h1, item: pageUrl },
      ],
    });

    let pageHtml = html
      .replace(/<title>.*?<\/title>/i, `<title>${page.title}</title>`)
      .replace(
        /<meta name="description" content="[^"]*"\s*\/?>/i,
        `<meta name="description" content="${page.description}" />`
      )
      .replace(
        /<meta property="og:title" content="[^"]*"\s*\/?>/i,
        `<meta property="og:title" content="${page.title}" />`
      )
      .replace(
        /<meta property="og:description" content="[^"]*"\s*\/?>/i,
        `<meta property="og:description" content="${page.description}" />`
      )
      .replace(
        /<meta property="og:url" content="[^"]*"\s*\/?>/i,
        `<meta property="og:url" content="${pageUrl}" />`
      )
      .replace(
        /<meta name="twitter:title" content="[^"]*"\s*\/?>/i,
        `<meta name="twitter:title" content="${page.title}" />`
      )
      .replace(
        /<meta name="twitter:description" content="[^"]*"\s*\/?>/i,
        `<meta name="twitter:description" content="${page.description}" />`
      )
      .replace(
        '</head>',
        `    <link rel="canonical" href="${pageUrl}" />\n    <script type="application/ld+json">${breadcrumbLd}</script>\n  </head>`
      )
      .replace(
        '<div id="root"></div>',
        `<div id="root"></div><noscript><main style="max-width:760px;margin:40px auto;font-family:sans-serif;padding:16px"><h1>${page.h1}</h1><p>${page.summary}</p><p><a href="${pageUrl}">Attempt 2 Free Full Tests — No Sign-Up Required</a></p></main></noscript>`
      );

    const examOutDir = path.join(distDir, 'exam', page.slug);
    fs.mkdirSync(examOutDir, { recursive: true });
    fs.writeFileSync(path.join(examOutDir, 'index.html'), pageHtml, 'utf8');
  }
  console.log('✅ Generated static SEO HTML pages for /exam/upsc, /exam/uppsc, /exam/tgt, /exam/pgt');
}

// Security (SEC-06): Ensure NO protected question bank JSONs are exposed in dist/
const protectedDirsInDist = [
  path.resolve(distDir, 'tgt_pgt'),
  path.resolve(distDir, 'full_mocks'),
  path.resolve(distDir, 'topic_wise'),
  path.resolve(distDir, 'data', 'tgt_pgt'),
  path.resolve(distDir, 'data', 'full_mocks'),
  path.resolve(distDir, 'data', 'topic_wise'),
];
for (const dir of protectedDirsInDist) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
    console.log(`🔒 Removed protected static paper directory from dist: ${path.relative(distDir, dir)}`);
  }
}
