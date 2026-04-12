import { Directive, signal } from '@angular/core';
import { BrnDialogOverlay } from '@spartan-ng/brain/dialog';
import { classes } from '../../utils';
import type { ClassValue } from 'clsx';

@Directive({
	selector: '[hlmDialogOverlay],[brnDialogOverlay][hlm]',
	hostDirectives: [BrnDialogOverlay],
	host: {
		'data-slot': 'dialog-overlay',
	},
})
export class HlmDialogOverlay {
	private readonly _additionalClasses = signal<ClassValue>('');

	constructor() {
		classes(() => [
			'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/80',
			this._additionalClasses(),
		]);
	}

	setClass(classes: string): void {
		this._additionalClasses.set(classes);
	}
}
