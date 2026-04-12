import { Directive, signal } from '@angular/core';
import { BrnDialogDescription } from '@spartan-ng/brain/dialog';
import { classes } from '../../utils';
import type { ClassValue } from 'clsx';

@Directive({
	selector: '[hlmDialogDescription]',
	hostDirectives: [BrnDialogDescription],
	host: {
		'data-slot': 'dialog-description',
	},
})
export class HlmDialogDescription {
	private readonly _additionalClasses = signal<ClassValue>('');

	constructor() {
		classes(() => ['text-muted-foreground text-sm', this._additionalClasses()]);
	}

	setClass(classes: string): void {
		this._additionalClasses.set(classes);
	}
}
