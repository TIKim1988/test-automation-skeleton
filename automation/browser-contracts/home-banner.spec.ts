import { test, expect } from '@playwright/test';
import { customSteps } from '../steps/custom';

test('같은 이름의 다른 슬라이더가 있어도 이벤트 배너의 첫 슬라이드와 링크를 선택한다', async ({ page }) => {
  await page.route('https://home-banner.test/', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: `
    <main><section><div role="region" aria-label="이벤트 배너"><a id="banner" href="/event/inactive">이벤트</a></div>
      <button aria-label="1번으로 이동" onclick="document.querySelector('#banner').href='/event/banner'">첫 배너</button></section>
      <section><button aria-label="1번으로 이동" onclick="document.querySelector('#banner').href='/event/wrong'">다른 슬라이더</button></section></main>` }));
  await page.route('https://home-banner.test/event/**', route => route.fulfill({ contentType: 'text/html', body: '<main>Event</main>' }));
  await page.goto('https://home-banner.test/');
  await customSteps.open_home_banner(page, { action: 'custom' }, {});
  await expect(page).toHaveURL('https://home-banner.test/event/banner');
});
