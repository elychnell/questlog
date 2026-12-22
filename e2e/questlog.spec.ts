import { expect, test, type Page } from '@playwright/test';
import type { Game, GameFormData } from '../src/types/types';

// Exempeldata för testerna (titlar som inte finns i steamLibrary.json)
const INITIAL_GAMES: Game[] = [
  {
    id: '1',
    title: 'Chrono Trigger',
    platform: 'SNES',
    status: 'completed',
    rating: 5,
    coverUrl: '',
    notes: 'Klassiskt rollspel',
  },
  {
    id: '2',
    title: 'Metroid Dread',
    platform: 'Nintendo Switch',
    status: 'playing',
    rating: 4,
    coverUrl: '',
    notes: 'Snabbt och utmanande',
  },
  {
    id: '3',
    title: 'Zelda Tears',
    platform: 'Nintendo Switch',
    status: 'want',
    rating: null,
    coverUrl: '',
    notes: 'Ska börjas snart',
  },
];

type MockApiState = {
  games: Game[];
  postRequests: GameFormData[];
};

/**
 * Interceptar (mockar) alla anrop mot Questlogs REST-API så att testerna
 * blir snabba, stabila (deterministiska) och inte ändrar riktig produktionsdata.
 */
async function setupApiMock(page: Page, initialGames: Game[] = INITIAL_GAMES): Promise<MockApiState> {
  const state: MockApiState = {
    games: initialGames.map((game) => ({ ...game })),
    postRequests: [],
  };

  await page.route(/\/api\/emil-l\/games(\/[^?]+)?(\?.*)?$/, async (route) => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());
    const idMatch = url.pathname.match(/\/api\/emil-l\/games\/([^/]+)$/);
    const gameId = idMatch?.[1];

    // GET /games eller GET /games?status=...
    if (method === 'GET' && !gameId) {
      const status = url.searchParams.get('status');
      const result = status
        ? state.games.filter((game) => game.status === status)
        : state.games;

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(result),
      });
      return;
    }

    // POST /games
    if (method === 'POST' && !gameId) {
      const body = request.postDataJSON() as GameFormData;
      state.postRequests.push(body);

      const newGame: Game = {
        ...body,
        id: `game-new-${state.postRequests.length}`,
      };
      state.games.push(newGame);

      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(newGame),
      });
      return;
    }

    // GET /games/:id
    if (method === 'GET' && gameId) {
      const game = state.games.find((item) => item.id === gameId);
      if (!game) {
        await route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Game not found' }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(game),
      });
      return;
    }

    // PATCH /games/:id
    if (method === 'PATCH' && gameId) {
      const updates = request.postDataJSON() as Partial<GameFormData>;
      const index = state.games.findIndex((item) => item.id === gameId);
      if (index === -1) {
        await route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Game not found' }),
        });
        return;
      }

      state.games[index] = { ...state.games[index], ...updates };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(state.games[index]),
      });
      return;
    }

    // DELETE /games/:id
    if (method === 'DELETE' && gameId) {
      const index = state.games.findIndex((item) => item.id === gameId);
      if (index === -1) {
        await route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Game not found' }),
        });
        return;
      }

      state.games.splice(index, 1);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ deleted: true }),
      });
      return;
    }

    await route.continue();
  });

  return state;
}

test.describe('Flöde 1: Bibliotek, filtrering och sortering', () => {
  test('visar spelbiblioteket och behåller valt statusfilter efter omladdning', async ({ page }) => {
    // Arrange
    await setupApiMock(page);
    await page.goto('/');

    // Assert – alla tre spelen visas initialt
    await expect(page.getByRole('heading', { name: 'Chrono Trigger' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Metroid Dread' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Zelda Tears' })).toBeVisible();

    // Act – filtrera på "Playing"
    const playingButton = page.getByRole('button', { name: 'Playing' });
    await playingButton.click();

    // Assert – endast Metroid Dread syns och knappen är markerad
    await expect(playingButton).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('heading', { name: 'Metroid Dread' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Chrono Trigger' })).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Zelda Tears' })).toBeHidden();

    // Act – ladda om sidan för att verifiera localStorage
    await page.reload();

    // Assert – filtret finns kvar efter reload
    await expect(page.getByRole('button', { name: 'Playing' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('heading', { name: 'Metroid Dread' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Chrono Trigger' })).toBeHidden();
  });

  test('sorterar spel efter titel, växlar ordning och sorterar efter betyg', async ({ page }) => {
    // Arrange
    await setupApiMock(page);
    await page.goto('/');

    const cardHeadings = page.locator('main a h2');
    await expect(cardHeadings).toHaveText([
      'Chrono Trigger',
      'Metroid Dread',
      'Zelda Tears',
    ]);

    // Act – växla till fallande ordning (Z–A)
    await page.getByRole('button', { name: 'Sort descending' }).click();

    // Assert
    await expect(cardHeadings).toHaveText([
      'Zelda Tears',
      'Metroid Dread',
      'Chrono Trigger',
    ]);

    // Act – sortera efter betyg (fallande)
    await page.getByLabel('Sort by:').selectOption('rating');

    // Assert – 5★, 4★, Not rated
    await expect(cardHeadings).toHaveText([
      'Chrono Trigger',
      'Metroid Dread',
      'Zelda Tears',
    ]);
  });
});

test.describe('Flöde 2: Skapa, redigera och ta bort spel (CRUD)', () => {
  test('lägger till ett nytt spel med decimal speltid och visar korrekt formatering', async ({ page }) => {
    // Arrange
    await setupApiMock(page);
    await page.goto('/');

    // Act – navigera till formuläret och fyll i ett spel med 4.1 timmars speltid (246 min = 4h 6m)
    await page.getByRole('link', { name: '+Add game' }).click();
    await expect(page).toHaveURL('/games/new');

    await page.getByLabel('Title:').fill('Hollow Echo');
    await page.getByLabel('Platform:').fill('PC');
    await page.getByLabel('Playtime:').fill('4.1');
    await page.getByLabel('Status:').selectOption('playing');
    await page.getByLabel('Rating:').fill('5');
    await page.getByLabel('Notes:').fill('Fantastiskt indiespel');
    await page.getByRole('button', { name: 'Add Game' }).click();

    // Assert – bekräftelse visas och appen skickar vidare till detaljsidan
    await expect(page.getByText('Game saved successfully! Redirecting...')).toBeVisible();
    await expect(page).toHaveURL('/games/game-new-1');

    await expect(page.getByRole('heading', { name: 'Hollow Echo' })).toBeVisible();
    await expect(page.getByText('PC')).toBeVisible();
    await expect(page.getByText('Playing')).toBeVisible();
    await expect(page.getByText('Fantastiskt indiespel')).toBeVisible();
    // Fångar flyttalsbuggen: 4.1 * 60 = 245.99999999999997, utan Math.round visas "4h 5.999999999999972m"
    await expect(page.getByText('4h 6m', { exact: true })).toBeVisible();
  });

  test('redigerar ett befintligt spel och visar uppdaterad information', async ({ page }) => {
    // Arrange
    await setupApiMock(page);
    await page.goto('/');

    // Act – öppna Metroid Dread och gå till redigeringssidan
    await page.getByRole('link', { name: /Metroid Dread/ }).click();
    await expect(page).toHaveURL('/games/2');
    await page.getByRole('link', { name: 'Edit Game' }).click();
    await expect(page).toHaveURL('/games/2/edit');

    await page.getByLabel('Title:').fill('Metroid Dread Remastered');
    await page.getByLabel('Status:').selectOption('completed');
    await page.getByRole('button', { name: 'Update Game' }).click();

    // Assert – bekräftelse och uppdaterad detaljsida
    await expect(page.getByText('Game updated successfully! Redirecting...')).toBeVisible();
    await expect(page).toHaveURL('/games/2');
    await expect(page.getByRole('heading', { name: 'Metroid Dread Remastered' })).toBeVisible();
    await expect(page.getByText('Completed')).toBeVisible();
  });

  test('tar bort ett spel efter bekräftelse och återvänder till startsidan', async ({ page }) => {
    // Arrange
    await setupApiMock(page);
    await page.goto('/');

    // Act – öppna Chrono Trigger och godkänn confirm-dialogen innan klick
    await page.getByRole('link', { name: /Chrono Trigger/ }).click();
    await expect(page).toHaveURL('/games/1');

    page.once('dialog', async (dialog) => {
      expect(dialog.message()).toBe('Are you sure you want to delete this game?');
      await dialog.accept();
    });

    await page.getByRole('button', { name: 'Delete Game' }).click();

    // Assert – omdirigering till startsidan och spelet är borttaget
    await expect(page.getByText('Game deleted successfully! Redirecting...')).toBeVisible();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { name: 'Chrono Trigger' })).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Metroid Dread' })).toBeVisible();
  });
});

test.describe('Flöde 3: Negativa fall (validering och felhantering)', () => {
  test('negativt fall: hindrar inskickning vid ogiltig Cover URL', async ({ page }) => {
    // Arrange
    const mockState = await setupApiMock(page);
    await page.goto('/games/new');

    // Act – fyll i en URL som inte matchar http:// eller https://
    await page.getByLabel('Title:').fill('Ogiltigt spel');
    await page.getByLabel('Platform:').fill('PC');
    const coverInput = page.getByLabel('Cover URL:');
    await coverInput.fill('inte-en-url');
    await page.getByRole('button', { name: 'Add Game' }).click();

    // Assert – HTML5-valideringen stoppar formuläret och inget POST-anrop skickas
    const hasPatternMismatch = await coverInput.evaluate(
      (element: HTMLInputElement) => element.validity.patternMismatch,
    );
    expect(hasPatternMismatch).toBe(true);
    await expect(page).toHaveURL('/games/new');
    expect(mockState.postRequests).toHaveLength(0);
  });

  test('negativt fall: visar felmeddelande vid 404 för saknat spel och 404-sida för okänd URL', async ({ page }) => {
    // Arrange
    await setupApiMock(page);

    // Act – navigera till ett spel-ID som ger 404 från API:et
    await page.goto('/games/finns-inte');

    // Assert – användaren får ett tydligt felmeddelande
    await expect(page.getByText('Spelet kunde inte hittas.')).toBeVisible();

    // Act – navigera till en helt okänd rutt
    await page.goto('/okand-sida');

    // Assert – 404-sidan och tillbakalänken fungerar
    await expect(page.getByRole('heading', { name: '404 – Page not found' })).toBeVisible();
    await page.getByRole('link', { name: 'Back to games' }).click();
    await expect(page).toHaveURL('/');
  });
});
