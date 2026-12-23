import { test, expect } from '@playwright/test';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { customSteps } from '../steps/custom';

const server = createServer((request, response) => {
  const url = new URL(request.url!, 'http://localhost');
  if (url.pathname === '/short') {
    response.writeHead(302, { Location: '/forms/view?source=banner' });
    response.end();
    return;
  }
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (url.pathname !== '/fixture') {
    response.end('<main id="section">Destination</main>');
    return;
  }
  const href = url.searchParams.get('href')!;
  const target = url.searchParams.get('target') ?? '_self';
  const click = url.searchParams.has('wrong') ? `onclick="event.preventDefault();location.href='/wrong'"` : '';
  response.end(`<main><section><div role="region" aria-label="이벤트 배너">
    <a id="first" href="${href}" target="${target}" ${click}>첫 배너</a>
    <a href="/blog/story">두 번째 배너</a></div>
    <div aria-hidden="true"><button aria-label="1번으로 이동">첫 슬라이드</button>
    <button aria-label="2번으로 이동">두 번째 슬라이드</button></div></section>
    <section><button aria-label="1번으로 이동" onclick="document.querySelector('#first').href='/wrong'">다른 슬라이더</button></section></main>`);
});
let origin: string;

test.beforeAll(async () => {
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>(resolve => server.close(() => resolve()));
});

for (const scenario of [
  { name: '상대 URL', path: '/event/banner' },
  { name: '절대 URL', path: '/forms/view', absolute: true },
  { name: '새 탭', path: '/forms/view', absolute: true, newTab: true },
  { name: '단축 링크 리디렉션', path: '/short', final: '/forms/view?source=banner' },
  { name: '새 탭의 단축 링크 리디렉션', path: '/short', final: '/forms/view?source=banner', newTab: true },
  { name: 'URL의 앵커', path: '/event/banner#section' },
]) {
  test(`${scenario.name}에서 클릭 전에 확인한 URL과 실제 목적지가 일치한다`, async ({ page }) => {
    const href = scenario.absolute ? origin + scenario.path : scenario.path;
    const query = new URLSearchParams({ href, target: scenario.newTab ? '_blank' : '_self' });
    await page.goto(`${origin}/fixture?${query}`);
    await customSteps.open_home_banner(page, { action: 'custom' }, {});
    expect(page.context().pages().at(-1)!.url()).toBe(new URL(scenario.final ?? scenario.path, origin).href);
  });
}

test('두 번째 슬라이드는 첫 번째 링크와 구분해 목적지를 확인한다', async ({ page }) => {
  await page.goto(`${origin}/fixture?href=/event/first`);
  await customSteps.open_home_banner(page, { action: 'custom', value: '2' }, {});
  await expect(page).toHaveURL(`${origin}/blog/story`);
});

test('실제 이동 URL이 사전에 확인한 URL과 다르면 실패한다', async ({ page }) => {
  await page.goto(`${origin}/fixture?href=/event/expected&wrong=1`);
  await expect(customSteps.open_home_banner(page, { action: 'custom', timeoutMs: 500 }, {})).rejects.toThrow('toHaveURL');
  await expect(page).toHaveURL(`${origin}/wrong`);
});

test('웹 URL이 아닌 링크는 클릭 전에 실패한다', async ({ page }) => {
  await page.goto(`${origin}/fixture?${new URLSearchParams({ href: 'javascript:void(0)' })}`);
  await expect(customSteps.open_home_banner(page, { action: 'custom' }, {})).rejects.toThrow('웹 URL이 아니야');
});
