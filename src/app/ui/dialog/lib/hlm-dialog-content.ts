import { Directive, signal } from '@angular/core';
import { BrnDialogContent } from '@spartan-ng/brain/dialog';
import { classes } from '../../utils';
import type { ClassValue } from 'clsx';

@Directive({
	selector: '[hlmDialogContent],[brnDialogContent][hlm]',
	hostDirectives: [BrnDialogContent],
	host: {
		'data-slot': 'dialog-content',
	},
})
export class HlmDialogContent {
	private readonly _additionalClasses = signal<ClassValue>('');

	constructor() {
		classes(() => [
			'bg-background border-border fixed top-1/2 left-1/2 z-50 grid w-full max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 border p-6 shadow-lg duration-200',
			'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
			'sm:rounded-lg',
			this._additionalClasses(),
		]);
	}

	setClass(classes: string): void {
		this._additionalClasses.set(classes);
	}
}
