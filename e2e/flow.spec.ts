import { expect, test, type Page } from '@playwright/test';

async function answerCurrent(page: Page, correct = true) {
  // Reads the current item through the test hook, then answers with the on-screen pad.
  const item = await page.evaluate(async () => {
    const { game, useApp } = (window as any).__mc;
    const pid = useApp.getState().profileId;
    const run = (await game.activeRun(pid)) ?? (await game.activePlacementRun(pid));
    return run?.items[run.position]?.item ?? null;
  });
  if (!item) return false;
  const a = item.answer;
  const tap = async (s: string) => { for (const ch of s) await page.getByTestId(`key-${ch}`).tap(); };
  if (a.kind === 'choice') {
    await page.getByTestId(`choice-${correct ? a.index : (a.index + 1) % item.choices.length}`).tap();
    return true;
  }
  if (a.kind === 'fraction' || a.kind === 'quotientRemainder') {
    const [x, y] = a.kind === 'fraction' ? [a.num, a.den] : [a.q, a.r];
    await tap(String(x));
    await page.getByTestId('field-1').tap();
    await tap(String(correct ? y : y + 1));
  } else {
    let s = a.kind === 'int' ? String(a.value) : a.kind === 'money' ? (a.cents / 100).toFixed(2) : String(a.hundredths / 100);
    if (!correct) s = String(Number(s) + 1);
    await tap(s);
  }
  await page.getByTestId('submit').tap();
  return true;
}

test('onboarding → placement → shift → payslip, then offline reload keeps progress', async ({ page, context }) => {
  await page.goto('/?e2e');
  await page.getByTestId('new-player').tap();
  for (let i = 0; i < 5; i++) await page.getByTestId('story-next').tap();
  await page.getByTestId('name').fill('Robin');
  await page.getByTestId('create').tap();
  await page.getByTestId('opt-sports').tap();
  await page.getByTestId('interest-next').tap();
  await page.getByTestId('opt-snow').tap();
  await page.getByTestId('interest-next').tap();
  await page.getByTestId('opt-dog').tap();
  await page.getByTestId('interest-next').tap();
  await page.getByTestId('opt-match').tap();
  await page.getByTestId('interest-next').tap();
  await page.getByTestId('start-placement').tap();

  // Placement round 1 (at most 12 items).
  for (let i = 0; i < 14; i++) {
    if (await page.getByTestId('placement-done').isVisible()) break;
    await page.getByTestId('prompt').waitFor();
    await answerCurrent(page, i % 4 !== 3);
    await page.waitForTimeout(700);
  }
  await expect(page.getByTestId('placement-done')).toBeVisible();
  await page.getByText('See the job board').tap();

  // Start the first unlocked career's shift and answer everything.
  await page.locator('[data-testid^="work-"]').first().tap();
  for (let i = 0; i < 25; i++) {
    if (await page.getByTestId('payslip').isVisible()) break;
    await page.getByTestId('prompt').waitFor();
    const correct = i % 7 !== 3;
    await answerCurrent(page, correct);
    // A wrong placement item gets neutral feedback (no "Got it"); a wrong job task shows the explanation.
    const gotIt = page.getByTestId('got-it');
    if (!correct && (await gotIt.waitFor({ timeout: 1500 }).then(() => true, () => false))) await gotIt.tap();
    else await page.waitForTimeout(950);
  }
  await expect(page.getByTestId('payslip')).toBeVisible();
  const wallet = await page.getByTestId('wallet').textContent();
  expect(wallet).not.toBe('$0');

  // Offline: the service worker serves the app and IndexedDB keeps progress.
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('wallet')).toHaveText(wallet!);
  await page.getByTestId('go-jobs').tap();
  await expect(page.locator('[data-testid^="work-"]').first()).toBeVisible();
});
