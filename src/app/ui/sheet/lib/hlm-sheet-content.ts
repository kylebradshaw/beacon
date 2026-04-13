import { computed, Directive, signal } from '@angular/core';
import { injectExposesStateProvider, injectExposedSideProvider } from '@spartan-ng/brain/core';
import { classes } from '../../utils';
import type { ClassValue } from 'clsx';

@Directive({
	selector: '[hlmSheetContent],[brnSheetContent][hlm]',
	host: {
		'data-slot': 'sheet-content',
		'[attr.data-state]': 'state()',
		'[attr.data-side]': 'side()',
	},
})
export class HlmSheetContent {
	private readonly _additionalClasses = signal<ClassValue>('');
	private readonly _stateProvider = injectExposesStateProvider({ optional: true });
	private readonly _sideProvider = injectExposedSideProvider({ optional: true });
	readonly state = computed(() => this._stateProvider?.state() ?? 'closed');
	readonly side = computed(() => this._sideProvider?.side() ?? 'right');

	constructor() {
		classes(() => [
			'bg-background data-[state=open]:animate-in data-[state=closed]:animate-out fixed z-50 flex flex-col gap-4 shadow-lg transition ease-in-out data-[state=closed]:duration-300 data-[state=open]:duration-500 border-border',
			'data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:max-w-sm data-[side=right]:border-l data-[side=right]:data-[state=closed]:slide-out-to-right data-[side=right]:data-[state=open]:slide-in-from-right',
			'data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:max-w-sm data-[side=left]:border-r data-[side=left]:data-[state=closed]:slide-out-to-left data-[side=left]:data-[state=open]:slide-in-from-left',
			'data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:border-b data-[side=top]:data-[state=closed]:slide-out-to-top data-[side=top]:data-[state=open]:slide-in-from-top',
			'data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:border-t data-[side=bottom]:data-[state=closed]:slide-out-to-bottom data-[side=bottom]:data-[state=open]:slide-in-from-bottom',
			'p-6',
			this._additionalClasses(),
		]);
	}

	setClass(classes: string): void {
		this._additionalClasses.set(classes);
	}
}
