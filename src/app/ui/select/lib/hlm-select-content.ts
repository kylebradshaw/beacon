import { Directive } from '@angular/core';
import { classes } from '../../utils';

@Directive({
	selector: '[hlmSelectContent]',
	host: {
		'data-slot': 'select-content',
	},
})
export class HlmSelectContent {
	constructor() {
		classes(() =>
			'bg-popover text-popover-foreground data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 relative z-50 max-h-96 min-w-[8rem] overflow-hidden rounded-md border shadow-md',
		);
	}
}
