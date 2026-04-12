import { Directive } from '@angular/core';
import { classes } from '../../utils';

@Directive({
	selector: '[hlmSelectValue]',
	host: {
		'data-slot': 'select-value',
	},
})
export class HlmSelectValue {
	constructor() {
		classes(() => 'pointer-events-none');
	}
}
