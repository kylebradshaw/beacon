import { Directive, signal } from '@angular/core';
import { BrnSheetDescription } from '@spartan-ng/brain/sheet';
import { classes } from '../../utils';
import type { ClassValue } from 'clsx';

@Directive({
	selector: '[hlmSheetDescription]',
	hostDirectives: [BrnSheetDescription],
	host: {
		'data-slot': 'sheet-description',
	},
})
export class HlmSheetDescription {
	private readonly _additionalClasses = signal<ClassValue>('');

	constructor() {
		classes(() => ['text-muted-foreground text-sm', this._additionalClasses()]);
	}

	setClass(classes: string): void {
		this._additionalClasses.set(classes);
	}
}
