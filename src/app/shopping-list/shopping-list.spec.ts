import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { ShoppingList } from './shopping-list';
import { ShoppingListDataService } from './services/shopping-list-data.service';

type DataMock = Partial<Record<keyof ShoppingListDataService, unknown>>;

function buildDataMock(overrides: DataMock = {}): ShoppingListDataService {
  const base = {
    ensureConnected: () => {},
    categories: signal([]),
    shoppingItems: signal([]),
    amountTypes: signal([]),
    itemsForCategory: () => [],
    getCategoryKeyForItem: (c: { categoryId: number }) => c.categoryId,
    trackCategory: () => 'k',
    moveCategoryUp: () => {},
    moveCategoryDown: () => {},
    removeShoppingItem: () => {},
    deleteCategory: () => {},
    saveCategoryFromDialog: () => {},
    confirmNewOrEditedItem: () => {},
    getAmountTypeKey: (a: { amountTypeId: number; localId?: number }) =>
      a.amountTypeId !== 0 ? a.amountTypeId : (a.localId ?? 0),
    findItemSuggestion: () => null
  };
  return { ...base, ...overrides } as unknown as ShoppingListDataService;
}

async function createComponent(data: ShoppingListDataService): Promise<{
  component: ShoppingList;
  fixture: ComponentFixture<ShoppingList>;
}> {
  await TestBed.configureTestingModule({
    imports: [ShoppingList],
    providers: [{ provide: ShoppingListDataService, useValue: data }]
  }).compileComponents();

  const fixture = TestBed.createComponent(ShoppingList);
  const component = fixture.componentInstance;
  await fixture.whenStable();
  return { component, fixture };
}

describe('ShoppingList', () => {
  let component: ShoppingList;
  let fixture: ComponentFixture<ShoppingList>;

  beforeEach(async () => {
    const created = await createComponent(buildDataMock());
    component = created.component;
    fixture = created.fixture;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('ShoppingList — podpowiedź kategorii i jednostki', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('stosuje podpowiedź po debounce, gdy użytkownik nic nie ruszył', async () => {
    const data = buildDataMock({
      categories: signal([
        { categoryId: 7, categoryName: 'Nabiał', deleted: false, savedTime: null },
        { categoryId: 9, categoryName: 'Pieczywo', deleted: false, savedTime: null }
      ]),
      amountTypes: signal([{ amountTypeId: 3, typeName: 'kg', deleted: false, savedTime: null }]),
      findItemSuggestion: () => ({ itemCategoryId: 9, itemAmountTypeId: 3 })
    });
    const { component } = await createComponent(data);

    component.newItemDialogOpen = true;
    component.newItemCategoryIndex = 0;
    component.newItemAmountTypeId = null;
    component.newItemName = 'chleb';
    component.onNewItemNameChange();
    vi.advanceTimersByTime(300);

    expect(component.newItemCategoryIndex).toBe(1);
    expect(component.newItemAmountTypeId).toBe(3);
    expect(component.suggestionApplied).toBe(true);
  });

  it('nie stosuje podpowiedzi, gdy użytkownik sam zmienił kategorię', async () => {
    const data = buildDataMock({
      categories: signal([
        { categoryId: 7, categoryName: 'Nabiał', deleted: false, savedTime: null },
        { categoryId: 9, categoryName: 'Pieczywo', deleted: false, savedTime: null }
      ]),
      findItemSuggestion: () => ({ itemCategoryId: 9, itemAmountTypeId: 3 })
    });
    const { component } = await createComponent(data);

    component.newItemDialogOpen = true;
    component.newItemName = 'chleb';
    component.onNewItemCategoryChange();
    component.onNewItemNameChange();
    vi.advanceTimersByTime(300);

    expect(component.newItemCategoryIndex).toBe(0);
    expect(component.suggestionApplied).toBe(false);
  });

  it('nie stosuje podpowiedzi w trybie edycji istniejącej pozycji', async () => {
    const data = buildDataMock({
      categories: signal([{ categoryId: 9, categoryName: 'Pieczywo', deleted: false, savedTime: null }]),
      findItemSuggestion: () => ({ itemCategoryId: 9, itemAmountTypeId: 3 })
    });
    const { component } = await createComponent(data);

    component.newItemDialogOpen = true;
    component.editingShoppingItem = {
      shoppingItemId: 1,
      itemName: 'Chleb',
      itemCategoryId: 7,
      itemAmountTypeId: 1,
      amount: 1,
      bought: false,
      sendToBought: false,
      deleted: false
    };
    component.newItemName = 'chleb';
    component.onNewItemNameChange();
    vi.advanceTimersByTime(300);

    expect(component.newItemCategoryIndex).toBe(0);
    expect(component.suggestionApplied).toBe(false);
  });

  it('resetuje stan podpowiedzi przy zamknięciu dialogu', async () => {
    const { component } = await createComponent(buildDataMock());

    component.newItemDialogOpen = true;
    component.suggestionApplied = true;
    component.closeNewItemDialog();

    expect(component.suggestionApplied).toBe(false);
  });
});