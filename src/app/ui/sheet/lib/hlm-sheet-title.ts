import { Directive, signal } from '@angular/core';
import { BrnSheetTitle } from '@spartan-ng/brain/sheet';
import { classes } from '../../utils';
import type { ClassValue } from 'clsx';

@Directive({
	selector: '[hlmSheetTitle]',
	hostDirectives: [BrnSheetTitle],
	host: {
		'data-slot': 'sheet-title',
	},
})
export class HlmSheetTitle {
	private readonly _additionalClasses = signal<ClassValue>('');

	constructor() {
		classes(() => ['text-foreground text-lg font-semibold', this._additionalClasses()]);
	}

	setClass(classes: string): void {
		this._additionalClasses.set(classes);
	}
}
