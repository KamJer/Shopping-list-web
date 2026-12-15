import { inject, Injectable } from '@angular/core';
import { TokenService } from '../../core/services/token.service';
import { Category } from '../models/category.model';
import { ShoppingItem } from '../models/shopping-item.model';
import { AmountType } from '../models/amount-type.model';
import { ShoppingListStateService } from './shopping-list-state.service';
import { ShoppingListWsService } from './shopping-list-ws.service';

/**
 * Fasada: stan listy + WebSocket — to samo publiczne API co wcześniej dla komponentów.
 */
@Injectable({ providedIn: 'root' })
export class ShoppingListDataService {
  private readonly state = inject(ShoppingListStateService);
  private readonly ws = inject(ShoppingListWsService);
  private readonly tokenService = inject(TokenService);
  private nextClientId = 0;

  readonly categories = this.state.categories;
  readonly shoppingItems = this.state.shoppingItems;
  readonly amountTypes = this.state.amountTypes;

  /** Po udanym wylogowaniu: wyczyszczenie listy i zamknięcie WS przed kolejnym logowaniem. */
  clearSessionForLogout(): void {
    this.state.resetForLogout();
    this.ws.resetForLogout();
  }

  ensureConnected(): void {
    this.ws.ensureConnected();
  }

  getCategoryKeyForItem(category: Category): number {
    return this.state.getCategoryKeyForItem(category);
  }

  itemsForCategory(category: Category): ShoppingItem[] {
    return this.state.itemsForCategory(category);
  }

  trackCategory(_index: number, c: Category): string {
    return this.state.trackCategory(_index, c);
  }

  getAmountTypeKey(unit: AmountType): number {
    return this.state.getAmountTypeKey(unit);
  }

  setShoppingItemBought(item: ShoppingItem, bought: boolean): void {
    const updated = { ...item, bought, sendToBought: bought ? item.sendToBought : false };
    const userName = this.tokenService.getUserName();

    if (item.shoppingItemId === 0) {
      this.ws.sendPutShoppingItem(updated, userName);
    } else {
      this.ws.sendPostShoppingItem(updated, userName);
    }

    this.state.shoppingItems.update(items => items.map(i => i === item ? updated : i));
  }

  /**
   * Ręczna akcja użytkownika (przycisk strzałki): oznacza kupione elementy jako wysłane na listę "Kupione".
   * Poza inicjalizacją to jedyne miejsce automatycznej zmiany `sendToBought`.
   */
  sendBoughtItemsToBoughtList(): void {
    const userName = this.tokenService.getUserName();
    this.state.shoppingItems.update(items => {
      const next = items.map(item => {
        if (!item.bought || item.sendToBought) {
          return item;
        }
        const updated: ShoppingItem = { ...item, sendToBought: true, savedTime: new Date() };
        if (updated.shoppingItemId === 0) {
          this.ws.sendPutShoppingItem(updated, userName);
        } else {
          this.ws.sendPostShoppingItem(updated, userName);
        }
        return updated;
      });
      return next;
    });
  }

  removeShoppingItem(item: ShoppingItem): void {
    this.ws.sendDeleteShoppingItem(item, this.tokenService.getUserName());
    this.state.shoppingItems.update(items => items.filter(i => i !== item));
  }

  moveCategoryUp(index: number): void {
    this.state.moveCategoryUp(index);
  }

  moveCategoryDown(index: number): void {
    this.state.moveCategoryDown(index);
  }

  deleteCategory(category: Category): void {
    const key = this.state.getCategoryKeyForItem(category);
    this.ws.sendDeleteCategory(category, this.tokenService.getUserName());
    this.state.categories.update(c => c.filter(x => this.state.getCategoryKeyForItem(x) !== key));
    this.state.shoppingItems.update(items => items.filter(i => i.itemCategoryId !== key));
  }

  saveCategoryFromDialog(name: string, editing: Category | null): void {
    const trimmed = name.trim();
    if (!trimmed) {
      return;
    }
    const userName = this.tokenService.getUserName();
    if (editing) {
      const updated = { ...editing, categoryName: trimmed, savedTime: new Date() };
      this.ws.sendPostCategory(updated, userName);
      this.state.categories.update(cats => cats.map(c => c === editing ? updated : c));
      return;
    }
    const newCategory: Category = {
      categoryId: 0,
      categoryName: trimmed,
      deleted: false,
      savedTime: new Date(),
      localId: --this.nextClientId
    };
    this.state.categories.update(c => [...c, newCategory]);
    this.ws.sendPutCategory(newCategory, userName);
  }

  saveAmountTypeFromDialog(name: string, editing: AmountType | null): void {
    const trimmed = name.trim();
    if (!trimmed) {
      return;
    }
    const userName = this.tokenService.getUserName();
    if (editing) {
      const updated = { ...editing, typeName: trimmed, savedTime: new Date() };
      this.ws.sendPostAmountType(updated, userName);
      this.state.amountTypes.update(list => list.map(u => u === editing ? updated : u));
      return;
    }
    const unit: AmountType = {
      amountTypeId: 0,
      typeName: trimmed,
      deleted: false,
      savedTime: new Date(),
      localId: --this.nextClientId
    };
    this.state.amountTypes.update(list => [...list, unit]);
    this.ws.sendPutAmountType(unit, userName);
  }

  deleteAmountType(unit: AmountType): void {
    const key = this.state.getAmountTypeKey(unit);
    const userName = this.tokenService.getUserName();
    this.ws.sendDeleteAmountType(unit, userName);
    this.state.amountTypes.update(list => list.filter(u => this.state.getAmountTypeKey(u) !== key));
    this.state.shoppingItems.update(items => items.filter(i => i.itemAmountTypeId !== key));
  }

  confirmNewOrEditedItem(params: {
    categoryIndex: number;
    amountTypeId: number;
    name: string;
    amount: number;
    existing: ShoppingItem | null;
  }): void {
    const existing = params.existing;

    if (existing) {
      const cats = this.state.categories();
      const cat = cats[params.categoryIndex];
      if (!cat) {
        return;
      }
      const userName = this.tokenService.getUserName();
      const key = this.state.getCategoryKeyForItem(cat);
      const updated = {
        ...existing,
        itemName: params.name.trim(),
        amount: params.amount,
        itemCategoryId: key,
        itemAmountTypeId: params.amountTypeId,
        savedTime: new Date()
      };
      this.ws.sendPostShoppingItem(updated, userName);
      this.state.shoppingItems.update(items => items.map(i => i === existing ? updated : i));
      return;
    }

    // Nowy przedmiot — najpierw próba scalenia z istniejącym o tej samej
    // znormalizowanej nazwie i typie miary (reguła mergeOrAddShoppingItem,
    // wcześniej używana wyłącznie przy dodawaniu z przepisu).
    this.mergeOrAddShoppingItem({
      categoryIndex: params.categoryIndex,
      amountTypeId: params.amountTypeId,
      name: params.name,
      amount: params.amount
    });
  }

  mergeOrAddShoppingItem(params: {
    categoryIndex: number;
    amountTypeId: number;
    name: string;
    amount: number;
  }): boolean {
    const trimmedName = params.name.trim().toLowerCase();
    const existing = this.state.shoppingItems().find(
      i => !i.deleted
        && i.itemName.trim().toLowerCase() === trimmedName
        && i.itemAmountTypeId === params.amountTypeId
    );

    if (existing) {
      const updated = { ...existing, amount: (existing.amount ?? 0) + params.amount, savedTime: new Date() };
      this.ws.sendPostShoppingItem(updated, this.tokenService.getUserName());
      this.state.shoppingItems.update(items => items.map(i => i === existing ? updated : i));
      return true;
    }

    const cats = this.state.categories();
    const cat = cats[params.categoryIndex];
    if (!cat) {
      return false;
    }
    const key = this.state.getCategoryKeyForItem(cat);
    const item: ShoppingItem = {
      shoppingItemId: 0,
      itemCategoryId: key,
      itemAmountTypeId: params.amountTypeId,
      itemName: params.name.trim(),
      amount: params.amount,
      bought: false,
      sendToBought: false,
      deleted: false,
      savedTime: new Date(),
      localId: --this.nextClientId
    };
    this.state.shoppingItems.update(items => [...items, item]);
    this.ws.sendPutShoppingItem(item, this.tokenService.getUserName());
    return false;
  }

  /**
   * Podpowiedź kategorii i jednostki na podstawie istniejącego przedmiotu o tej samej
   * znormalizowanej nazwie (dokładnie ta sama reguła co w mergeOrAddShoppingItem:
   * trim + toLowerCase). Przy wielu trafieniach wygrywa rekord z najnowszym savedTime.
   * Zwraca null, gdy nazwa jest pusta albo gdy pasujący przedmiot ma kategorię lub
   * jednostkę, które już nie istnieją na liście (wtedy szukamy dalej po kandydatach).
   */
  findItemSuggestion(name: string): { itemCategoryId: number; itemAmountTypeId: number } | null {
    const normalized = name.trim().toLowerCase();
    if (!normalized) {
      return null;
    }
    const candidates = this.state.shoppingItems()
      .filter(i => !i.deleted && i.itemName.trim().toLowerCase() === normalized)
      .sort((a, b) => (b.savedTime?.getTime() ?? 0) - (a.savedTime?.getTime() ?? 0));
    for (const item of candidates) {
      if (item.itemCategoryId == null || item.itemAmountTypeId == null) {
        continue;
      }
      const categoryExists = this.state.categories().some(
        c => this.state.getCategoryKeyForItem(c) === item.itemCategoryId
      );
      const unitExists = this.state.amountTypes().some(
        u => this.state.getAmountTypeKey(u) === item.itemAmountTypeId
      );
      if (categoryExists && unitExists) {
        return { itemCategoryId: item.itemCategoryId, itemAmountTypeId: item.itemAmountTypeId };
      }
    }
    return null;
  }

  /**
   * Podpowiedzi nazw do autocomplete: istniejące, nienuszone przedmioty,
   * których znormalizowana nazwa (trim + toLowerCase) zaczyna się od podanego
   * prefiksu. Dokładne trafienia są pomijane (obsługuje je findItemSuggestion),
   * duplikaty zwijane do nazwy z najnowszego zapisu, wyniki sortowane malejąco
   * po savedTime i obcinane do 8.
   */
  findItemNameSuggestions(name: string): string[] {
    const normalized = name.trim().toLowerCase();
    if (!normalized) {
      return [];
    }
    const seen = new Map<string, { displayName: string; savedTime: number }>();
    for (const item of this.state.shoppingItems()) {
      if (item.deleted) {
        continue;
      }
      const displayName = item.itemName.trim();
      if (!displayName) {
        continue;
      }
      const key = displayName.toLowerCase();
      if (!key.startsWith(normalized) || key === normalized) {
        continue;
      }
      const savedTime = item.savedTime?.getTime() ?? 0;
      const existing = seen.get(key);
      if (existing === undefined || savedTime > existing.savedTime) {
        seen.set(key, { displayName, savedTime });
      }
    }
    return [...seen.values()]
      .sort((a, b) => b.savedTime - a.savedTime)
      .slice(0, 8)
      .map(entry => entry.displayName);
  }
}
