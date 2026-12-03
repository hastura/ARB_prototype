import { expect, test } from '@playwright/test';

for (const [width, height, language] of [[1440, 900, 'en'], [390, 844, 'id'], [320, 568, 'en']]) {
  test(`L fits six complete dialogue rows in one ${width} × ${height} screen`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/?embed=1#/home/L?lang=${language}`);
    const band = page.locator('.client-dialog-band');
    const rows = band.locator('.client-panel');
    await expect(rows).toHaveCount(6);
    const background = await rows.first().locator('.client-panel-track').evaluate(async track => {
      const url = getComputedStyle(track).backgroundImage.slice(5, -2);
      const image = new Image();
      image.src = url;
      await image.decode();
      return { url, width: image.naturalWidth };
    });
    expect(background.url).toMatch(/\/assets\/client-hero-ijk\/l-room-v02\.webp$/);
    expect(background.width).toBe(1600);
    await band.evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    const bandBounds = await band.boundingBox();
    expect(bandBounds.height).toBeLessThanOrEqual(height + 1);
    expect(bandBounds.height).toBeGreaterThanOrEqual(height - 1);
    let previousBottom = 0;
    for (const row of await rows.all()) {
      const bounds = await row.boundingBox();
      expect(bounds.x).toBeCloseTo(0, 0);
      expect(bounds.width).toBeCloseTo(width, 0);
      expect(bounds.y).toBeGreaterThanOrEqual(previousBottom - 1);
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(height + 1);
      previousBottom = bounds.y + bounds.height;
      const caption = row.locator('p');
      if (await caption.count()) {
        const words = await caption.boundingBox();
        expect(words.y).toBeGreaterThanOrEqual(bounds.y - 1);
        expect(words.y + words.height).toBeLessThanOrEqual(previousBottom + 1);
      }
      await expect.poll(() => row.locator('.client-panel-track img').evaluate(im => im.complete && im.naturalWidth > 0)).toBe(true);
    }
    await expect(rows.nth(4).locator('p')).toHaveCount(0);
    await expect(rows.locator('p')).toHaveCount(5);
  });
}

test('L reveals dialogue automatically and scroll moves the image behind its caption', async ({ page }) => {
  await page.goto('/?embed=1#/home/L?lang=en');
  const band = page.locator('.client-dialog-band');
  const captions = band.locator('.client-panel p');
  await expect(captions.last()).toHaveCSS('opacity', '0');
  await band.scrollIntoViewIfNeeded();
  await expect(captions.first()).toHaveCSS('opacity', '1');
  await expect(captions.last()).toHaveCSS('opacity', '0');
  await expect(captions.last()).toHaveCSS('opacity', '1');
  const row = band.locator('.client-panel').nth(2);
  const imageOffset = () => row.locator('.client-panel-track').evaluate(el => new DOMMatrix(getComputedStyle(el).transform).m42);
  const captionOffset = () => row.evaluate(el => el.querySelector('p').getBoundingClientRect().top - el.getBoundingClientRect().top);
  const before = await imageOffset();
  const captionBefore = await captionOffset();
  await page.evaluate(() => scrollBy({ top: 250, behavior: 'instant' }));
  await expect.poll(imageOffset).toBeGreaterThan(before + 3);
  expect(await captionOffset()).toBeCloseTo(captionBefore, 0);
});

test('L goes from Bumi to the original featured story without the recommendations shelf; K retains its ensemble', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?embed=1#/home/L?lang=en');
  const chapters = page.locator('[data-native-character]');
  await expect(chapters).toHaveCount(3);
  await expect(chapters.last()).toHaveAttribute('data-native-character', 'bumi');
  await expect(page.locator('[data-native-ensemble]')).toHaveCount(0);
  const story = page.locator('.story-band');
  await expect(story.getByRole('heading')).toHaveText(/The Art of Reflecting/);
  await expect(story.locator('[data-book-stage]')).toBeVisible();
  await expect(story.getByRole('link', { name: /Discover the story/ })).toHaveAttribute('href', /ebook\/the-art-of-reflecting/);
  const shelf = page.locator('[data-preview-l-books="ebook"]');
  expect((await story.boundingBox()).y).toBeGreaterThan((await chapters.last().boundingBox()).y);
  await expect(shelf).toHaveCount(0);
  await page.goto('/?embed=1#/home/K?lang=en');
  await expect(page.locator('[data-native-ensemble]')).toHaveCount(1);
  await expect(page.locator('[data-preview-l-books]')).toHaveCount(0);
});

test('rapid, interrupted shelf selections keep the rail stable and all actions on the selected book', async ({ page }) => {
  await page.goto('/?embed=1#/ebook?v=L&lang=en');
  const shelf = page.locator('[data-preview-l-books="ebook"]');
  const tabs = shelf.getByRole('tab');
  await expect(tabs).toHaveCount(5);
  const rail = shelf.locator('[data-shelf-rail]');
  await rail.scrollIntoViewIfNeeded();
  const width = (await rail.boundingBox()).width;
  await tabs.first().focus();
  for (const key of ['End', 'ArrowLeft', 'Home', 'ArrowRight']) {
    await page.keyboard.press(key);
    expect(Math.abs((await rail.boundingBox()).width - width)).toBeLessThan(1);
  }
  const book = tabs.nth(1);
  await expect(book).toHaveAttribute('aria-selected', 'true');
  await expect(book).toBeFocused();
  const panel = shelf.getByRole('tabpanel');
  await expect(panel.getByRole('heading')).toHaveText('The Way Home');
  await expect(panel.getByRole('link', { name: /Discover/i })).toHaveAttribute('href', /ebook\/jalan-pulang/);
  const reflection = panel.getByRole('link', { name: /reflection/i });
  await expect(reflection).toHaveAttribute('href', /renungan\/jalan-pulang/);
  await panel.getByRole('button', { name: /Purchase/ }).click();
  await expect(page.getByRole('dialog')).toContainText('The Way Home');
  await page.keyboard.press('Escape');
  await reflection.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Way Home');
  await page.locator('.reflection-back').click();
  await expect(book).toBeFocused();
  await expect(book).toHaveAttribute('aria-selected', 'true');
});

test('mobile reduced-motion catalogue opens the chosen book details and reflection', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?embed=1#/ebook?v=L&lang=id');
  const shelf = page.locator('[data-preview-l-books="ebook"]');
  await shelf.getByRole('tab', { name: /Di Antara Musim/i }).click();
  const panel = shelf.getByRole('tabpanel');
  await expect(panel.getByRole('heading')).toHaveText('Di Antara Musim');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await panel.locator('a[href*="/ebook/di-antara-musim"]').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Di Antara Musim');
  await page.getByRole('link', { name: /Tulis renungan/i }).first().click();
  await expect(page).toHaveURL(/renungan\/di-antara-musim/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Di Antara Musim');
  await expect(page.getByRole('textbox').first()).toBeVisible();
});

test('floating L navigation replaces the main header after scrolling on home and Ebook', async ({ page }) => {
  for (const route of ['/home/L?lang=en', '/ebook?v=L&lang=en']) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/?embed=1#${route}`);
    const floating = page.locator('[data-floating-nav]');
    await expect(floating).toBeHidden();
    await page.evaluate(() => scrollTo({ top: 450, behavior: 'instant' }));
    await expect(floating.getByRole('link', { name: 'Ebook' })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    const menu = floating.getByRole('button');
    await menu.click();
    await expect(page.getByRole('dialog').getByRole('link', { name: 'Reflection' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
  }
});

test.describe('L Ebook shelf gestures', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('pan arrows and swipe select the same books while vertical swipe scrolls', async ({ page, context }) => {
    await page.goto('/?embed=1#/ebook?v=L&lang=en');
    const shelf = page.locator('[data-preview-l-books="ebook"]');
    const panel = shelf.getByRole('tabpanel');
    await shelf.getByRole('button', { name: 'Previous book' }).tap();
    await expect(panel.getByRole('heading')).toHaveText('Time to Breathe');
    await shelf.getByRole('button', { name: 'Next book' }).tap();
    await expect(panel.getByRole('heading')).toHaveText('A Quiet Space');
    const rail = shelf.locator('[data-shelf-rail]');
    await rail.scrollIntoViewIfNeeded();
    const cdp = await context.newCDPSession(page);
    async function swipe(dx, dy) {
      const box = await rail.boundingBox();
      const x = Math.round(box.x + box.width / 2);
      const y = Math.round(box.y + box.height / 2);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (const progress of [.25, .5, .75, 1]) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * progress, y: y + dy * progress }] });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    await swipe(-120, 0);
    await expect(panel.getByRole('heading')).toHaveText('The Way Home');
    await swipe(120, 0);
    await expect(panel.getByRole('heading')).toHaveText('A Quiet Space');
    const scroll = await page.evaluate(() => scrollY);
    await swipe(0, 70);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(scroll);
    await expect(panel.getByRole('heading')).toHaveText('A Quiet Space');
    await cdp.detach();
  });
});

for (const [width, height] of [[1900, 1060], [390, 844]]) {
  test(`L pins the character stage flush to the viewport at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/?embed=1#/home/L?lang=en');
    const chapter = page.locator('[data-character-native]');
    const stage = chapter.locator('[data-character-native-stage]');
    await expect(chapter).toHaveClass(/is-native-scroll/);
    const range = await stage.evaluate(el => {
      const spacer = el.parentElement;
      return { start: spacer.getBoundingClientRect().top + scrollY, travel: parseFloat(getComputedStyle(spacer).paddingBottom) };
    });
    const stops = JSON.parse(await chapter.getAttribute('data-native-stops'));
    for (const character of ['aksa', 'rasa', 'bumi']) {
      await page.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), range.start + range.travel * stops[character]);
      await expect(chapter).toHaveAttribute('data-native-active', character);
      await expect.poll(async () => {
        const box = await stage.boundingBox();
        return Math.max(Math.abs(box.y), Math.abs(box.y + box.height - height));
      }).toBeLessThan(2);
      await expect(chapter.locator(`[data-native-character="${character}"] [data-native-copy]`)).toBeInViewport({ ratio: 1 });
    }
  });
}

test('L floating navigation slides in from offscreen on every entrance', async ({ page }) => {
  const height = 844;
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height });
    await page.goto('/?embed=1#/home/L?lang=en');
    const floating = page.locator('[data-floating-nav]');
    for (let entrance = 0; entrance < 2; entrance++) {
      await expect(floating).toBeHidden();
      await expect(floating).toHaveAttribute('inert', '');
      const rest = await floating.evaluate(el => {
        const { top, bottom } = el.getBoundingClientRect();
        return { top, bottom };
      });
      expect(width < 768 ? rest.bottom : height - rest.top).toBeLessThanOrEqual(-3);

      // Sample rendered frames during real scrolling rather than seeking the transition.
      await floating.evaluate(el => {
        window.floatingFrames = new Promise(resolve => {
          const start = performance.now();
          const samples = [];
          function sample(time) {
            const style = getComputedStyle(el);
            if (!el.inert) samples.push({
              y: new DOMMatrix(style.transform).m42,
              opacity: Number(style.opacity),
            });
            if (time - start < 900) requestAnimationFrame(sample);
            else resolve(samples);
          }
          requestAnimationFrame(sample);
        });
      });
      await page.mouse.move(width / 2, height / 2);
      await page.mouse.wheel(0, 180);
      const frames = await page.evaluate(() => window.floatingFrames);
      const direction = width < 768 ? -1 : 1;
      expect(frames.some(frame => frame.y * direction >= 30 && frame.opacity < .7)).toBe(true);
      expect(frames.some(frame => frame.y * direction > 2 && frame.y * direction < 28 && frame.opacity > .5)).toBe(true);
      await expect(floating).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
      await expect(floating).toHaveCSS('opacity', '1');

      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    }
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await page.evaluate(() => scrollTo({ top: 1500, behavior: 'instant' }));
  const floating = page.locator('[data-floating-nav]');
  await expect(floating).toBeVisible();
  await expect(floating).toHaveCSS('transition-duration', '0s');
  await expect(floating).toHaveCSS('transform', 'none');
});
