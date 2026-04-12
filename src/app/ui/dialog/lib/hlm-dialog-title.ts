import { Directive, signal } from '@angular/core';
import { BrnDialogTitle } from '@spartan-ng/brain/dialog';
import { classes } from '../../utils';
import type { ClassValue } from 'clsx';

@Directive({
	selector: '[hlmDialogTitle]',
	hostDirectives: [BrnDialogTitle],
	host: {
		'data-slot': 'dialog-title',
	},
})
export class HlmDialogTitle {
	private readonly _additionalClasses = signal<ClassValue>('');

	constructor() {
		classes(() => ['text-lg font-semibold leading-none tracking-tight', this._additionalClasses()]);
	}

	setClass(classes: string): void {
		this._additionalClasses.set(classes);
	}
}
