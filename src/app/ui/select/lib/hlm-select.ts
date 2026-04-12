import { Directive } from '@angular/core';
import { classes } from '../../utils';

@Directive({
	selector: '[hlmSelect]',
	host: {
		'data-slot': 'select',
	},
})
export class HlmSelect {
	constructor() {
		classes(() => 'spartan-select space-y-2');
	}
}
