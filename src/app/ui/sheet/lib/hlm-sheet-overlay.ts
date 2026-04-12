import { Directive, signal } from '@angular/core';
import { BrnSheetOverlay } from '@spartan-ng/brain/sheet';
import { classes } from '../../utils';
import type { ClassValue } from 'clsx';

@Directive({
	selector: '[hlmSheetOverlay],[brnSheetOverlay][hlm]',
	hostDirectives: [BrnSheetOverlay],
	host: {
		'data-slot': 'sheet-overlay',
	},
})
export class HlmSheetOverlay {
	private readonly _additionalClasses = signal<ClassValue>('');

	constructor() {
		classes(() => [
			'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/50',
			this._additionalClasses(),
		]);
	}

	setClass(classes: string): void {
		this._additionalClasses.set(classes);
	}
}
