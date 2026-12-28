import { Component, Input, inject, type OnChanges } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { renderChart, type ChartModel, type ChartStyle } from '../../../../shared/chart-svg';

@Component({ selector: 'app-kundli-chart', standalone: true, template: '<div [innerHTML]="svg"></div>' })
export class KundliChartComponent implements OnChanges {
  @Input({ required: true }) model!: ChartModel;
  @Input() style: ChartStyle = 'north';
  @Input() title = 'D1 राशि';
  svg: SafeHtml = '';
  private readonly sanitizer = inject(DomSanitizer);
  ngOnChanges(): void {
    // Safe only because renderChart emits fixed markup and escapes the title.
    this.svg = this.sanitizer.bypassSecurityTrustHtml(renderChart(this.model, this.style, this.title));
  }
}
