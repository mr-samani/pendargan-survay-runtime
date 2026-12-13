import { CommonModule } from '@angular/common';
import { Component, Injector, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { AppConsts } from '../../../core/models/app-consts';
import { QuestionBase } from '../shared/question.base';
import { parseSurveyLocationAnswer, serializeSurveyLocationAnswer, type SurveyLocationCoordinates } from './location-answer';

@Component({
  selector: 'question-location',
  imports: [CommonModule],
  templateUrl: './Location.html',
  styleUrl: './Location.scss',
})
export class Location extends QuestionBase implements OnInit, OnDestroy {
  private readonly injector = inject(Injector);
  readonly coordinates = signal<SurveyLocationCoordinates | null>(null);
  readonly locating = signal(false);
  readonly error = signal<string | null>(null);
  readonly displayCoordinates = computed(() => {
    const value = this.coordinates();
    return value && serializeSurveyLocationAnswer(value) ? value : null;
  });

  ngOnInit(): void {
    effect(() => {
      this.runtimeEffectRevision();
      this.coordinates.set(parseSurveyLocationAnswer(this.question().answer));
    }, { injector: this.injector });
  }

  ngOnDestroy(): void {
    this.locating.set(false);
  }

  coordinateValue(key: keyof SurveyLocationCoordinates): string {
    const value = this.coordinates()?.[key];
    return typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
  }

  updateLatitude(value: string): void {
    this.updateCoordinate('latitude', value);
  }
  updateLongitude(value: string): void {
    this.updateCoordinate('longitude', value);
  }
  updateZoom(value: string): void {
    this.updateCoordinate('zoom', value);
  }

  useCurrentLocation(): void {
    if (this.disabled() || this.locating()) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this.error.set('Geolocation is not available in this browser.');
      return;
    }
    this.locating.set(true);
    this.error.set(null);
    navigator.geolocation.getCurrentPosition(
      position => {
        const current = this.coordinates();
        const next: SurveyLocationCoordinates = Object.freeze({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          zoom: current?.zoom ?? 18,
        });
        this.coordinates.set(next);
        this.publish(next);
        this.locating.set(false);
      },
      error => {
        this.locating.set(false);
        this.error.set(error.code === error.PERMISSION_DENIED
          ? 'Location permission was denied.'
          : error.code === error.TIMEOUT
            ? 'Getting your location timed out. Try again.'
            : 'Your location could not be determined.');
      },
      {
        enableHighAccuracy: AppConsts.enableHighAccuracyGPS === true,
        timeout: 15000,
        maximumAge: 60000,
      },
    );
  }

  private updateCoordinate(key: keyof SurveyLocationCoordinates, raw: string): void {
    if (this.disabled()) return;
    const parsed = raw.trim() === '' ? null : Number(raw);
    const current = this.coordinates() ?? { latitude: Number.NaN, longitude: Number.NaN, zoom: 18 };
    const next = Object.freeze({
      ...current,
      [key]: parsed ?? Number.NaN,
    }) as SurveyLocationCoordinates;
    this.coordinates.set(next);
    this.error.set(null);
    this.publish(next);
  }

  private publish(value: SurveyLocationCoordinates): void {
    const serialized = serializeSurveyLocationAnswer(value);
    const questionRef = this.question().uniqueIdPerForm ?? this.question().uniqueId ?? '';
    this.publishRuntimeAnswerChange({
      kind: 'question-value',
      questionRef,
      value: serialized,
    });
  }
}
