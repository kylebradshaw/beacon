import { Component, input, model, signal } from '@angular/core';
import { BrnSlider, BrnSliderRange, BrnSliderThumb, BrnSliderTrack } from '@spartan-ng/brain/slider';
import { classes } from '../../utils';
import type { ClassValue } from 'clsx';

@Component({
	selector: 'hlm-slider',
	standalone: true,
	imports: [BrnSlider, BrnSliderTrack, BrnSliderRange, BrnSliderThumb],
	host: {
		'data-slot': 'slider',
	},
	template: `
		<div
			brnSlider
			#slider="brnSlider"
			[value]="[value()]"
			[min]="min()"
			[max]="max()"
			[step]="step()"
			[disabled]="disabled()"
			(valueChange)="onValueChange($event)"
			class="relative flex w-full touch-none items-center select-none data-[disabled]:opacity-50"
		>
			<div
				brnSliderTrack
				class="bg-muted relative h-1.5 w-full grow overflow-hidden rounded-full"
			>
				<div
					brnSliderRange
					class="bg-primary absolute h-full"
				></div>
			</div>
			<div
				brnSliderThumb
				class="border-primary bg-background ring-ring/50 absolute block h-4 w-4 rounded-full border shadow-sm transition-[color,box-shadow] hover:ring-4 focus-visible:ring-4 focus-visible:outline-none disabled:pointer-events-none"
				style="top: 50%; margin-top: -8px"
			></div>
		</div>
	`,
})
export class HlmSlider {
	readonly value = model<number>(0);
	readonly min = input<number>(0);
	readonly max = input<number>(100);
	readonly step = input<number>(1);
	readonly disabled = input<boolean>(false);
	private readonly _additionalClasses = signal<ClassValue>('');

	constructor() {
		classes(() => ['block w-full', this._additionalClasses()]);
	}

	onValueChange(values: number[]): void {
		this.value.set(values[0] ?? 0);
	}

	setClass(classes: string): void {
		this._additionalClasses.set(classes);
	}
}
