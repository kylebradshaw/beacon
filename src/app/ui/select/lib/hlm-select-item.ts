import { Directive } from '@angular/core';
import { classes } from '../../utils';

@Directive({
	selector: '[hlmSelectItem]',
	host: {
		'data-slot': 'select-item',
	},
})
export class HlmSelectItem {
	constructor() {
		classes(() =>
			'focus:bg-accent focus:text-accent-foreground data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground relative flex w-full cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-hidden select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
		);
	}
}
