import { Component, input, signal } from '@angular/core';
import { BrnCheckbox } from '@spartan-ng/brain/checkbox';
import { classes } from '../../utils';
import type { ClassValue } from 'clsx';

@Component({
	selector: 'hlm-checkbox',
	standalone: true,
	imports: [BrnCheckbox],
	host: {
		'data-slot': 'checkbox',
	},
	template: `
		<brn-checkbox
			[checked]="checked()"
			[disabled]="disabled()"
			(checkedChange)="checked.set($event)"
			class="peer border-primary ring-ring/50 data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground data-[state=checked]:border-primary focus-visible:ring-[3px] h-4 w-4 shrink-0 rounded-[4px] border shadow-xs transition-shadow outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50"
		>
			<svg
				class="h-4 w-4 pointer-events-none"
				viewBox="0 0 15 15"
				fill="none"
				xmlns="http://www.w3.org/2000/svg"
			>
				<path
					d="M11.4669 3.72684C11.7558 3.91574 11.8369 4.30308 11.648 4.59198L7.39799 11.092C7.29783 11.2452 7.13556 11.3467 6.95402 11.3699C6.77247 11.3931 6.58989 11.3354 6.45446 11.2124L3.70446 8.71241C3.44905 8.48022 3.43023 8.08494 3.66242 7.82953C3.89461 7.57412 4.28989 7.5553 4.5453 7.78749L6.75292 9.79441L10.6018 3.90792C10.7907 3.61902 11.178 3.53795 11.4669 3.72684Z"
					fill="currentColor"
					fill-rule="evenodd"
					clip-rule="evenodd"
				></path>
			</svg>
		</brn-checkbox>
	`,
})
export class HlmCheckbox {
	readonly checked = signal(false);
	readonly disabled = input(false);
	private readonly _additionalClasses = signal<ClassValue>('');

	constructor() {
		classes(() => ['inline-flex items-center', this._additionalClasses()]);
	}

	setClass(classes: string): void {
		this._additionalClasses.set(classes);
	}
}
