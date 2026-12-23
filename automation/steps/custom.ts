import { expect, test } from '@playwright/test';
import type { CustomStepFn } from '../runner/interpreter';
import { CommercePage, won, productTotal, assertProductQuantity, positiveQuantity, type CartLine, type GuestProduct } from '../pages/commerce';
import { cartMutation } from '../pages/cart-mutations';

export const customSteps: Record<string, CustomStepFn> = {
  open_home_banner: async (page, step) => {
    const slide = positiveQuantity(step.value);
    const banner = page.getByRole('region', {name:'이벤트 배너', exact:true, includeHidden:true});
    // 화면의 도트는 aria-hidden 영역 안에 있지만 브라우저에서 실제 클릭할 수 있어.
    await page.locator('section').filter({has:banner}).getByRole('button', {name:`${slide}번으로 이동`, exact:true, includeHidden:true}).click();
    const link = banner.getByRole('link', {includeHidden:true}).nth(slide - 1);
    await expect(link).toBeVisible();
    const href = await link.getAttribute('href');
    if (!href) throw new Error('배너 목적지 URL이 없어.');
    const target = new URL(href, page.url());
    if (!['http:', 'https:'].includes(target.protocol)) throw new Error(`배너 목적지가 웹 URL이 아니야: ${href}`);
    // 단축 링크의 정상 리디렉션도 클릭 전에 확인해 최종 주소를 비교해.
    const response = await page.request.get(target.href, {timeout:step.timeoutMs ?? 15_000});
    const expected = new URL(response.url());
    if (target.hash) expected.hash = target.hash;
    const opensNewTab = (await link.getAttribute('target'))?.toLowerCase() === '_blank';
    const [destination] = await Promise.all([
      opensNewTab ? page.waitForEvent('popup') : Promise.resolve(page),
      link.click(),
    ]);
    await expect(destination, `선택한 배너 ${slide}의 목적지: ${target.href}`)
      .toHaveURL(expected.href, {timeout:step.timeoutMs ?? 15_000});
  },
  open_home_product: async (page) => {
    // 주소를 읽는 동안 팝업이 배경을 inert로 바꿔도 같은 링크를 유지해. 클릭은 팝업 핸들러가 처리해.
    const link = page.getByRole('tabpanel', {name:'헬스케어', exact:true, includeHidden:true})
      .getByRole('link', {name:/로마 베이브/, includeHidden:true});
    await expect(link).toBeVisible();
    const href = await link.getAttribute('href');
    if (!href || !href.startsWith('/product/')) throw new Error('인기상품 목적지가 유효하지 않아.');
    await link.click();
    await expect(page).toHaveURL(new URL(href, page.url()).href);
    await expect(page.getByRole('main').getByRole('heading', {name:'로마 베이브', exact:true})).toBeVisible();
  },
  assert_product_login_gate: async (page) => {
    const main = page.getByRole('main');
    const heading = page.getByRole('heading', { name: '로그인이 필요한 상품이에요.', exact: true });
    const gate = main.getByRole('region', { name: '성인 상품 로그인 안내', exact: true });
    await expect(heading.or(gate)).toBeVisible();
    if (await gate.isVisible()) {
      // 상품 정보에도 같은 링크가 있다. 구매 영역에 있는 링크와 상세 정보 제한 안내를 각각 확인한다.
      const link = gate.getByRole('link', { name: '로그인하고 상품보기', exact: true });
      await expect(link).toBeVisible();
      await expect(main.getByText('상세 정보는 로그인 후 볼 수 있어요.', { exact: true })).toBeVisible();
      const product = new URL(page.url());
      const signIn = new URL(await link.getAttribute('href') ?? '', product);
      expect(signIn.origin).toBe(product.origin);
      expect(signIn.pathname).toBe('/signin');
      expect(signIn.searchParams.get('callbackUrl'), '로그인 후 원래 상품으로 돌아가야 합니다.').toBe(product.pathname);
    } else {
      await expect(heading).toBeVisible();
      await expect(main.getByRole('link', { name: '로그인', exact: true }),
        '로그인 안내 본문에 로그인 링크가 필요합니다.').toBeVisible();
    }
  },
  capture_product_price: async (page, _step, ctx) => {
    await assertProductQuantity(page, 1);
    ctx.unitPrice = await productTotal(page);
  },
  assert_product_price: async (page, step, ctx) => {
    const quantity = Number(step.value);
    if (typeof ctx.unitPrice !== 'number' || !Number.isInteger(quantity) || quantity < 1) throw new Error('기준 가격과 수량이 필요해.');
    await assertProductQuantity(page, quantity);
    await expect.poll(() => productTotal(page)).toBe(ctx.unitPrice * quantity);
  },
  prepare_cart: async (page, step, ctx) => {
    const commerce = new CommercePage(page, ctx.product as ConstructorParameters<typeof CommercePage>[1]);
    const quantity = positiveQuantity(step.value);
    ctx.unitPrice = await commerce.addProduct(quantity);
  },
  add_same_product: async (page, _step, ctx) => {
    if (typeof ctx.unitPrice !== 'number') throw new Error('기존 장바구니 기준 가격이 없어.');
    const product = ctx.product as GuestProduct;
    await new CommercePage(page, product).addProduct(1, [{product,quantity:1,unitPrice:ctx.unitPrice}]);
  },
  prepare_two_product_cart: async (page, _step, ctx) => {
    const first = ctx.product as GuestProduct;
    const second = ctx.secondary_product as GuestProduct;
    const unitPrice = await new CommercePage(page, first).addProduct();
    const firstLine = {product:first,quantity:1,unitPrice};
    const secondPrice = await new CommercePage(page, second).addProduct(1, [firstLine]);
    ctx.cartLines = [firstLine, {product:second,quantity:1,unitPrice:secondPrice}];
  },
  remove_primary_cart_item: async (page, _step, ctx) => {
    await new CommercePage(page, ctx.product as GuestProduct).cartRemoveButton().click();
    await cartMutation(page, 'DELETE', () => page.getByRole('button', {name:'빼기',exact:true}).click());
  },
  change_cart_quantity: async (page, step, ctx) => {
    if (step.value !== 'increase' && step.value !== 'decrease') throw new Error('장바구니 수량 방향은 increase 또는 decrease여야 해.');
    const button = new CommercePage(page, ctx.product as GuestProduct).cartRow().getByRole('button', {
      name:step.value === 'increase' ? '수량 증가' : '수량 감소',exact:true,
    });
    await cartMutation(page, 'PATCH', () => button.click());
  },
  confirm_cart_clear: async (page) => {
    await cartMutation(page, 'DELETE', () => page.getByRole('button', {name:'비우기',exact:true}).click());
  },
  confirm_cart_remove: async (page) => {
    await cartMutation(page, 'DELETE', () => page.getByRole('button', {name:'빼기',exact:true}).click());
  },
  assert_secondary_cart: async (page, _step, ctx) => {
    const lines = ctx.cartLines as CartLine[] | undefined;
    if (!lines || lines.length !== 2) throw new Error('서로 다른 두 상품의 준비 기록이 필요해.');
    const commerce = new CommercePage(page, ctx.product as GuestProduct);
    await expect(commerce.cartRow()).toHaveCount(0);
    await commerce.assertCartContents([lines[1]]);
  },
  assert_empty_cart: async (page, _step, ctx) => {
    await new CommercePage(page, ctx.product as GuestProduct).assertEmptyCart();
  },
  reload_page: async (page) => {
    await page.reload({waitUntil:'domcontentloaded'});
  },
  return_to_cart: async (page) => {
    await page.goBack({waitUntil:'domcontentloaded'});
    await expect(page).toHaveURL(/\/cart(?:\?|$)/);
  },
  open_search_product: async (page, _step, ctx) => {
    const product = ctx.product as GuestProduct;
    await page.getByRole('main').locator(`article a[href="/product/${product.guest_accessible_slug}"]`).click();
    await expect(page).toHaveURL((url) => url.pathname === `/product/${product.guest_accessible_slug}`);
    await expect(page.getByRole('main').getByRole('heading', {name:product.guest_accessible_name,exact:true})).toBeVisible();
  },
  search_for: async (page, step) => {
    if (!step.value?.trim()) throw new Error('검색어가 필요해.');
    const header = page.getByRole('banner');
    const input = header.getByRole('combobox', {name:'검색어',exact:true});
    if (!await input.isVisible()) await header.getByRole('button', {name:'검색',exact:true}).click();
    await expect(input).toBeVisible();
    await input.fill(step.value);
    // 입력만 하면 추천 목록이 열린다. Enter로 제출하고 현재 검색어의 결과 화면까지 기다린다.
    await input.press('Enter');
    await expect(page).toHaveURL(url => url.pathname === '/search' && url.searchParams.get('q') === step.value);
    await expect(page.getByRole('main').getByRole('heading', {
      name: `'${step.value}' 검색 결과`, level: 1, exact: true,
    })).toBeVisible();
  },
  assert_cart: async (page, step, ctx) => {
    const quantity = Number(step.value ?? '1');
    if (!Number.isInteger(quantity) || quantity < 1 || typeof ctx.unitPrice !== 'number') throw new Error('장바구니 수량과 기준 가격이 필요해.');
    await new CommercePage(page, ctx.product as ConstructorParameters<typeof CommercePage>[1]).assertCart(quantity, ctx.unitPrice);
  },
  assert_checkout: async (page, step, ctx) => {
    if (typeof ctx.unitPrice !== 'number') throw new Error('장바구니 준비 가격이 없어.');
    await new CommercePage(page, ctx.product as ConstructorParameters<typeof CommercePage>[1]).assertCheckout(ctx.unitPrice, positiveQuantity(step.value));
  },
  assert_search_results: async (page, step, ctx) => {
    const keyword = step.value ?? (ctx.search as {keyword_with_results:string}).keyword_with_results;
    await expect(page).toHaveURL((url) => url.pathname === '/search' && url.searchParams.get('q') === keyword);
    const product = ctx.product as {guest_accessible_slug:string};
    await expect(page.getByRole('main').locator(`article a[href="/product/${product.guest_accessible_slug}"]`)).toBeVisible();
    await expect(page.getByRole('main').getByRole('heading', {name:'검색 결과가 없습니다.',exact:true})).toHaveCount(0);
    if (step.params?.count !== undefined) {
      const count = positiveQuantity(String(step.params.count));
      await expect(page.getByRole('main').locator('article')).toHaveCount(count);
    }
  },
  assert_empty_search: async (page, _step, ctx) => {
    await expect(page).toHaveURL((url) => url.pathname === '/search' && url.searchParams.get('q') === (ctx.search as {keyword_no_match:string}).keyword_no_match);
    await expect(page.getByRole('main').getByRole('heading', {name:'검색 결과가 없습니다.', exact:true})).toBeVisible();
    await expect(page.getByRole('main').locator('article')).toHaveCount(0);
    // 결과 없음 heading과 상품 0개를 함께 검증해 로딩 중 빈 상태 통과를 막아.
  },
  assert_product_list: async (page) => {
    await expect.poll(() => page.getByRole('main').locator('article').count()).toBeGreaterThan(0);
  },
  assert_sorted_prices: async (page, step) => {
    const descending = step.value === 'desc';
    let observed: {text:string; price:number}[] = [];
    try {
    await expect.poll(async () => {
      const cards = page.getByRole('main').locator('article');
      const texts = await cards.allInnerTexts();
      if (texts.length < 2) return false;
      const prices = texts.map((text) => {
        const match = text.match(/[\d,]+원/);
        if (!match) throw new Error(`상품 판매가를 읽을 수 없어: ${text}`);
        return won(match[0]);
      });
      observed = texts.map((text, i) => ({text, price: prices[i]}));
      // 판매가 두 종류 이상인 데이터여야 미정렬 목록이 우연히 통과하는 걸 막을 수 있어.
      return new Set(prices).size > 1 && prices.every((price, i) => i === 0 || (descending ? prices[i - 1] >= price : prices[i - 1] <= price));
    }, { message: '화면에 표시된 상품 판매가가 선택한 순서로 정렬되어야 해.' }).toBe(true);
    } catch (error) {
      await test.info().attach('displayed-price-order', {body: JSON.stringify({url:page.url(), direction:step.value, products:observed}, null, 2), contentType:'application/json'});
      throw error;
    }
  },
};
