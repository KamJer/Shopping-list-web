import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';

import { TokenService } from '../../core/services/token.service';
import { ShoppingItem } from '../models/shopping-item.model';
import { ShoppingListDataService } from './shopping-list-data.service';
import { ShoppingListStateService } from './shopping-list-state.service';
import { ShoppingListWsService } from './shopping-list-ws.service';

describe('ShoppingListDataService', () => {
  let service: ShoppingListDataService;
  let state: ShoppingListStateService;
  let sendPut: ReturnType<typeof vi.fn>;
  let sendPost: ReturnType<typeof vi.fn>;

  function item(overrides: Partial<ShoppingItem> = {}): ShoppingItem {
    return {
      shoppingItemId: 0,
      itemAmountTypeId: 0,
      itemCategoryId: 0,
      itemName: '',
      amount: 0,
      bought: false,
      sendToBought: false,
      deleted: false,
      savedTime: new Date(),
      ...overrides
    };
  }

  beforeEach(() => {
    sendPut = vi.fn();
    sendPost = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ShoppingListWsService,
          useValue: {
            sendPutShoppingItem: sendPut,
            sendPostShoppingItem: sendPost
          }
        },
        {
          provide: TokenService,
          useValue: {
            getUserName: () => 'tester'
          }
        },
        ShoppingListStateService,
        ShoppingListDataService
      ]
    });
    service = TestBed.inject(ShoppingListDataService);
    state = TestBed.inject(ShoppingListStateService);
    state.resetForLogout();
  });

  describe('confirmNewOrEditedItem — dodawanie nowego przedmiotu', () => {
    it('wykonuje scalenie z istniejącym przedmiotem o tej samej znormalizowanej nazwie i typie miary', () => {
      state.shoppingItems.set([
        item({ shoppingItemId: 5, itemName: 'Mleko', itemAmountTypeId: 2, itemCategoryId: 1, amount: 1 })
      ]);

      service.confirmNewOrEditedItem({
        categoryIndex: 0,
        amountTypeId: 2,
        name: '  mleko ',
        amount: 3,
        existing: null
      });

      expect(sendPost).toHaveBeenCalledTimes(1);
      const posted = sendPost.mock.calls[0][0] as ShoppingItem;
      expect(posted.shoppingItemId).toBe(5);
      expect(posted.amount).toBe(4);
      expect(posted.itemName).toBe('Mleko');
      expect(state.shoppingItems()).toHaveLength(1);
      expect(sendPut).not.toHaveBeenCalled();
    });

    it('nie wykonuje scalenia przedmiotów o innym typie miary', () => {
      state.shoppingItems.set([
        item({ shoppingItemId: 5, itemName: 'Mleko', itemAmountTypeId: 2, itemCategoryId: 1, amount: 1 })
      ]);
      state.categories.set([
        { categoryId: 0, categoryName: 'Nabiał', deleted: false, savedTime: new Date(), localId: -1 }
      ]);

      service.confirmNewOrEditedItem({
        categoryIndex: 0,
        amountTypeId: 3,
        name: 'Mleko',
        amount: 2,
        existing: null
      });

      expect(sendPut).toHaveBeenCalledTimes(1);
      expect(sendPost).not.toHaveBeenCalled();
      expect(state.shoppingItems()).toHaveLength(2);
    });

    it('dodaje nowy przedmiot gdy nic nie pasuje', () => {
      state.categories.set([
        { categoryId: 0, categoryName: 'Nabiał', deleted: false, savedTime: new Date(), localId: -1 }
      ]);

      service.confirmNewOrEditedItem({
        categoryIndex: 0,
        amountTypeId: 2,
        name: 'Chleb',
        amount: 2,
        existing: null
      });

      expect(sendPut).toHaveBeenCalledTimes(1);
      const put = sendPut.mock.calls[0][0] as ShoppingItem;
      expect(put.itemName).toBe('Chleb');
      expect(put.amount).toBe(2);
      expect(state.shoppingItems()).toHaveLength(1);
    });
  });

  describe('confirmNewOrEditedItem — edycja istniejącego przedmiotu', () => {
    it('aktualizuje i wysyła POST bez scalzenia', () => {
      const existing = item({ shoppingItemId: 7, itemName: 'Mleko', itemAmountTypeId: 2, amount: 1 });
      state.shoppingItems.set([existing]);
      state.categories.set([
        { categoryId: 0, categoryName: 'Nabiał', deleted: false, savedTime: new Date(), localId: -1 }
      ]);

      service.confirmNewOrEditedItem({
        categoryIndex: 0,
        amountTypeId: 2,
        name: '  Mleko 2% ',
        amount: 9,
        existing
      });

      expect(sendPost).toHaveBeenCalledTimes(1);
      const posted = sendPost.mock.calls[0][0] as ShoppingItem;
      expect(posted.itemName).toBe('Mleko 2%');
      expect(posted.amount).toBe(9);
      expect(state.shoppingItems()).toHaveLength(1);
      expect(sendPut).not.toHaveBeenCalled();
    });
  });
});