import { Directive, signal } from '@angular/core';
import { BrnDialog } from '@spartan-ng/brain/dialog';
import { classes } from '../../utils';
import type { ClassValue } from 'clsx';

@Directive({
	selector: '[hlmDialog],[brnDialog][hlm]',
	hostDirectives: [
		{
			directive: BrnDialog,
			inputs: ['state', 'role', 'closeOnBackdropClick', 'closeDelay', 'closeOnOutsidePointerEvents'],
			outputs: ['closed', 'stateChanged'],
		},
	],
	host: {
		'data-slot': 'dialog',
	},
})
export class HlmDialog {
	private readonly _additionalClasses = signal<ClassValue>('');

	constructor() {
		classes(() => [this._additionalClasses()]);
	}

	setClass(classes: string): void {
		this._additionalClasses.set(classes);
	}
}
