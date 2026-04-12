import { Directive, signal } from '@angular/core';
import { BrnSheet } from '@spartan-ng/brain/sheet';
import { classes } from '../../utils';
import type { ClassValue } from 'clsx';

@Directive({
	selector: '[hlmSheet],[brnSheet][hlm]',
	hostDirectives: [{ directive: BrnSheet, inputs: ['side'] }],
	host: {
		'data-slot': 'sheet',
	},
})
export class HlmSheet {
	private readonly _additionalClasses = signal<ClassValue>('');

	constructor() {
		classes(() => [this._additionalClasses()]);
	}

	setClass(classes: string): void {
		this._additionalClasses.set(classes);
	}
}
