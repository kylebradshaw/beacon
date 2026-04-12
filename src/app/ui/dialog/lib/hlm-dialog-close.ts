import { Directive, signal } from '@angular/core';
import { BrnDialogClose } from '@spartan-ng/brain/dialog';
import { classes } from '../../utils';
import type { ClassValue } from 'clsx';

@Directive({
	selector: 'button[hlmDialogClose]',
	hostDirectives: [BrnDialogClose],
	host: {
		'data-slot': 'dialog-close',
	},
})
export class HlmDialogClose {
	private readonly _additionalClasses = signal<ClassValue>('');

	constructor() {
		classes(() => [
			'ring-offset-background focus:ring-ring absolute top-4 right-4 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus:ring-2 focus:ring-offset-2 focus:outline-none disabled:pointer-events-none',
			this._additionalClasses(),
		]);
	}

	setClass(classes: string): void {
		this._additionalClasses.set(classes);
	}
}
