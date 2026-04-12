import { Directive } from '@angular/core';
import { classes } from '../../utils';

@Directive({
	selector: '[hlmSelectLabel]',
	host: {
		'data-slot': 'select-label',
	},
})
export class HlmSelectLabel {
	constructor() {
		classes(() => 'text-muted-foreground text-xs font-medium uppercase tracking-wider');
	}
}
