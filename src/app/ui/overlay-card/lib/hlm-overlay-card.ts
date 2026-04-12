import { Directive } from '@angular/core';
import { classes } from '../../utils';

@Directive({
	selector: '[hlmOverlayCard]',
	host: {
		'data-slot': 'overlay-card',
	},
})
export class HlmOverlayCard {
	constructor() {
		classes(
			() =>
				'bg-card border border-border rounded-lg backdrop-blur-md shadow-[0_8px_24px_oklch(0_0_0/0.35)] z-[5] text-card-foreground',
		);
	}
}
