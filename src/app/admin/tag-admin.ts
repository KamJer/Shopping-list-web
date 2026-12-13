import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TagsService } from '../recipes/services/tags.service';
import { NotificationService } from '../core/services/notification';
import { Messages } from '../core/messages';
import { ConfirmService } from '../shared/confirm.service';
import { FocusDirective } from '../shared/focus.directive';

@Component({
  selector: 'app-tag-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, FocusDirective],
  templateUrl: './tag-admin.html',
  styleUrl: './tag-admin.css'
})
export class TagAdmin implements OnInit {
  private readonly tagsService = inject(TagsService);
  private readonly notify = inject(NotificationService);
  private readonly confirm = inject(ConfirmService);

  protected readonly messages = Messages;

  /** Reactive list from the shared TagsService — updates automatically after add/edit/delete. */
  readonly tags = this.tagsService.tags;
  readonly newTag = signal('');
  readonly isLoading = signal(false);
  readonly isSaving = signal(false);

  readonly editDialogOpen = signal(false);
  readonly editingTag = signal<string | null>(null);
  readonly editTagName = signal('');
  readonly isEditing = signal(false);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.tagsService.getAll().subscribe({
      next: () => this.isLoading.set(false),
      error: () => {
        this.isLoading.set(false);
        this.notify.show(Messages.admin.tagsLoadFailed, 'error');
      }
    });
  }

  addTag(): void {
    const tag = this.newTag().trim();
    if (!tag || this.isSaving()) {
      return;
    }
    if (this.tagsService.contains(tag)) {
      // Tag is already on the (reactive) list — adding it again is a no-op,
      // so clear the input without hitting the server (avoids a bogus 409).
      this.newTag.set('');
      return;
    }
    this.isSaving.set(true);
    this.tagsService.create(tag).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.newTag.set('');
        this.notify.show(Messages.admin.tagCreated, 'success');
      },
      error: () => {
        this.isSaving.set(false);
        this.notify.show(Messages.admin.tagCreateFailed, 'error');
      }
    });
  }

  async confirmDelete(tag: string): Promise<void> {
    const confirmed = await this.confirm.ask(
      Messages.admin.tagDeleteConfirm.replace('{tag}', tag),
      Messages.admin.tagDeleteConfirm.replace('{tag}', tag)
    );
    if (!confirmed) {
      return;
    }
    this.tagsService.delete(tag).subscribe({
      next: () => this.notify.show(Messages.admin.tagDeleted, 'success'),
      error: () => this.notify.show(Messages.admin.tagDeleteFailed, 'error')
    });
  }

  openEditTagDialog(tag: string): void {
    this.editingTag.set(tag);
    this.editTagName.set(tag);
    this.editDialogOpen.set(true);
  }

  closeEditTagDialog(): void {
    this.editDialogOpen.set(false);
    this.editingTag.set(null);
    this.editTagName.set('');
  }

  confirmEditTag(): void {
    const oldTag = this.editingTag();
    const newTag = this.editTagName().trim();
    if (!oldTag || !newTag || this.isEditing()) {
      return;
    }
    this.isEditing.set(true);
    this.tagsService.update(oldTag, newTag).subscribe({
      next: () => {
        this.isEditing.set(false);
        this.closeEditTagDialog();
        this.notify.show(Messages.admin.tagUpdated, 'success');
      },
      error: () => {
        this.isEditing.set(false);
        this.notify.show(Messages.admin.tagUpdateFailed, 'error');
      }
    });
  }
}
