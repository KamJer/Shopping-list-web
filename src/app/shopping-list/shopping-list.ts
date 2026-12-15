import { Component, HostListener, inject, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { ShoppingListDataService } from './services/shopping-list-data.service';
import { Category } from './models/category.model';
import { ShoppingItem } from './models/shopping-item.model';
import { canConfirmNewItem } from './utils/confirm-utils';
import { FocusDirective } from '../shared/focus.directive';

@Component({
  selector: 'app-shopping-list',
  standalone: true,
  imports: [CommonModule, FormsModule, FocusDirective],
  templateUrl: './shopping-list.html',
  styleUrl: './shopping-list.css'
})
export class ShoppingList implements OnInit {
  protected readonly data = inject(ShoppingListDataService);

  newCategoryDialogOpen = false;
  newCategoryName = '';
  editingCategory: Category | null = null;

  categoryMenuOpenKey: number | null = null;
  private readonly collapsedCategoryKeys = new Set<number>();

  newItemDialogOpen = false;
  editingShoppingItem: ShoppingItem | null = null;
  newItemCategoryIndex = 0;
  newItemAmountTypeId: number | null = null;
  newItemName = '';
  newItemAmount: number | null = null;
  suggestionApplied = false;
  nameSuggestions: string[] = [];
  nameSuggestionsOpen = false;
  nameSuggestionHighlighted = -1;
  private categoryTouched = false;
  private unitTouched = false;
  private suggestionTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    this.data.ensureConnected();
  }

  ngOnDestroy(): void {
    this.clearSuggestionTimer();
  }

  onNewItemNameChange(): void {
    this.updateNameSuggestions();
    this.clearSuggestionTimer();
    this.suggestionTimer = setTimeout(() => this.applyItemSuggestion(), 300);
  }

  updateNameSuggestions(): void {
    if (this.editingShoppingItem !== null) {
      this.nameSuggestions = [];
      this.nameSuggestionsOpen = false;
      this.nameSuggestionHighlighted = -1;
      return;
    }
    this.nameSuggestions = this.data.findItemNameSuggestions(this.newItemName);
    this.nameSuggestionsOpen = this.nameSuggestions.length > 0;
    this.nameSuggestionHighlighted = -1;
  }

  selectNameSuggestion(name: string): void {
    this.newItemName = name;
    this.nameSuggestionsOpen = false;
    this.nameSuggestionHighlighted = -1;
    this.clearSuggestionTimer();
    this.applyItemSuggestion();
  }

  onNewItemNameKeydown(event: KeyboardEvent): void {
    if (!this.nameSuggestionsOpen || this.nameSuggestions.length === 0) {
      return;
    }
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.nameSuggestionHighlighted =
          (this.nameSuggestionHighlighted + 1) % this.nameSuggestions.length;
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.nameSuggestionHighlighted =
          this.nameSuggestionHighlighted <= 0
            ? this.nameSuggestions.length - 1
            : this.nameSuggestionHighlighted - 1;
        break;
      case 'Enter':
        if (this.nameSuggestionHighlighted >= 0) {
          event.preventDefault();
          this.selectNameSuggestion(this.nameSuggestions[this.nameSuggestionHighlighted]);
        }
        break;
      case 'Escape':
        event.preventDefault();
        this.nameSuggestionsOpen = false;
        this.nameSuggestionHighlighted = -1;
        break;
    }
  }

  onNewItemCategoryChange(): void {
    this.categoryTouched = true;
  }

  onNewItemUnitChange(): void {
    this.unitTouched = true;
  }

  private applyItemSuggestion(): void {
    if (this.editingShoppingItem !== null || this.categoryTouched || this.unitTouched) {
      return;
    }
    const suggestion = this.data.findItemSuggestion(this.newItemName);
    if (suggestion === null) {
      return;
    }
    let changed = false;
    const cats = this.data.categories();
    const catIdx = cats.findIndex(c => this.data.getCategoryKeyForItem(c) === suggestion.itemCategoryId);
    if (catIdx >= 0 && catIdx !== this.newItemCategoryIndex) {
      this.newItemCategoryIndex = catIdx;
      changed = true;
    }
    if (suggestion.itemAmountTypeId !== this.newItemAmountTypeId) {
      this.newItemAmountTypeId = suggestion.itemAmountTypeId;
      changed = true;
    }
    if (changed) {
      this.suggestionApplied = true;
    }
  }

  private resetItemSuggestionState(): void {
    this.clearSuggestionTimer();
    this.suggestionApplied = false;
    this.categoryTouched = false;
    this.unitTouched = false;
    this.nameSuggestions = [];
    this.nameSuggestionsOpen = false;
    this.nameSuggestionHighlighted = -1;
  }

  private clearSuggestionTimer(): void {
    if (this.suggestionTimer !== null) {
      clearTimeout(this.suggestionTimer);
      this.suggestionTimer = null;
    }
  }

  moveCategoryUp(index: number): void {
    this.data.moveCategoryUp(index);
  }

  moveCategoryDown(index: number): void {
    this.data.moveCategoryDown(index);
  }

  deleteShoppingItem(item: ShoppingItem): void {
    this.data.removeShoppingItem(item);
  }

  onBoughtToggle(item: ShoppingItem, bought: boolean): void {
    this.data.setShoppingItemBought(item, bought);
  }

  sendBoughtItemsToBoughtList(): void {
    this.data.sendBoughtItemsToBoughtList();
  }

  visibleItemsForCategory(category: Category): ShoppingItem[] {
    const items = this.data.itemsForCategory(category);
    return items.filter(i => !i.sendToBought && !i.deleted);
  }

  readonly trackByCategory = (_index: number, c: Category): string =>
    this.data.trackCategory(_index, c);

  isCategoryMenuOpen(category: Category): boolean {
    return this.categoryMenuOpenKey === this.data.getCategoryKeyForItem(category);
  }

  isCategoryCollapsed(category: Category): boolean {
    return this.collapsedCategoryKeys.has(this.data.getCategoryKeyForItem(category));
  }

  toggleCategoryMenu(event: MouseEvent, category: Category): void {
    event.stopPropagation();
    const key = this.data.getCategoryKeyForItem(category);
    this.categoryMenuOpenKey = this.categoryMenuOpenKey === key ? null : key;
  }

  closeCategoryMenu(): void {
    this.categoryMenuOpenKey = null;
  }

  @HostListener('document:click')
  onDocumentClick(): void {
    this.closeCategoryMenu();
    this.nameSuggestionsOpen = false;
  }

  toggleCategoryCollapsedFromMenu(category: Category): void {
    const key = this.data.getCategoryKeyForItem(category);
    if (this.collapsedCategoryKeys.has(key)) {
      this.collapsedCategoryKeys.delete(key);
    } else {
      this.collapsedCategoryKeys.add(key);
    }
    this.closeCategoryMenu();
  }

  collapseCategoryMenuLabel(category: Category): string {
    return this.isCategoryCollapsed(category) ? 'Rozwiń kategorię' : 'Zwiń kategorię';
  }

  deleteCategory(category: Category): void {
    const key = this.data.getCategoryKeyForItem(category);
    this.data.deleteCategory(category);
    this.collapsedCategoryKeys.delete(key);
    this.closeCategoryMenu();
  }

  openEditCategoryDialog(category: Category): void {
    this.editingCategory = category;
    this.newCategoryName = category.categoryName;
    this.categoryMenuOpenKey = null;
    this.newCategoryDialogOpen = true;
  }

  openNewCategoryDialog(): void {
    this.editingCategory = null;
    this.newCategoryName = '';
    this.newCategoryDialogOpen = true;
  }

  closeNewCategoryDialog(): void {
    this.newCategoryDialogOpen = false;
    this.editingCategory = null;
    this.newCategoryName = '';
  }

  confirmNewCategory(): void {
    this.data.saveCategoryFromDialog(this.newCategoryName, this.editingCategory);
    this.closeNewCategoryDialog();
  }

  openNewItemDialog(category: Category): void {
    this.resetItemSuggestionState();
    this.editingShoppingItem = null;
    const cats = this.data.categories();
    const idx = cats.findIndex(
      c =>
        c.categoryId === category.categoryId &&
        c.categoryName === category.categoryName &&
        (c.localId ?? null) === (category.localId ?? null)
    );
    this.newItemCategoryIndex = idx >= 0 ? idx : 0;
    const at = this.data.amountTypes();
    this.newItemAmountTypeId = at.length > 0 ? this.data.getAmountTypeKey(at[0]) : null;
    this.newItemName = '';
    this.newItemAmount = null;
    this.newItemDialogOpen = true;
  }

  openEditItemDialog(item: ShoppingItem): void {
    this.resetItemSuggestionState();
    this.editingShoppingItem = item;
    const catKey = item.itemCategoryId;
    const cats = this.data.categories();
    const idx = catKey != null ? cats.findIndex(c => this.data.getCategoryKeyForItem(c) === catKey) : -1;
    this.newItemCategoryIndex = idx >= 0 ? idx : 0;
    const at = this.data.amountTypes();
    this.newItemAmountTypeId =
      item.itemAmountTypeId ?? (at[0] != null ? this.data.getAmountTypeKey(at[0]) : null);
    this.newItemName = item.itemName;
    this.newItemAmount = item.amount ?? null;
    this.newItemDialogOpen = true;
  }

  closeNewItemDialog(): void {
    this.resetItemSuggestionState();
    this.newItemDialogOpen = false;
    this.editingShoppingItem = null;
    this.newItemName = '';
    this.newItemAmount = null;
  }

  canConfirmNewItem(): boolean {
    return canConfirmNewItem(
      this.data.categories(),
      this.data.amountTypes(),
      this.newItemCategoryIndex,
      this.newItemAmountTypeId,
      this.newItemName,
      this.newItemAmount
    );
  }

  confirmNewItem(): void {
    if (!this.canConfirmNewItem() || this.newItemAmountTypeId == null) {
      return;
    }
    this.data.confirmNewOrEditedItem({
      categoryIndex: this.newItemCategoryIndex,
      amountTypeId: this.newItemAmountTypeId,
      name: this.newItemName,
      amount: Number(this.newItemAmount),
      existing: this.editingShoppingItem
    });
    this.closeNewItemDialog();
  }
}
