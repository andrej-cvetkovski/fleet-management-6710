import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthService, DEMO_CREDENTIALS } from '../../../core/auth/auth.service';
import { isRemembered } from '../../../core/supabase/session-storage';

@Component({
  selector: 'app-login',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly demo = DEMO_CREDENTIALS;
  protected readonly hidePassword = signal(true);
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
    /** Starts the way it was left last time. */
    remember: [isRemembered()],
  });

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(true);
    this.error.set(null);
    try {
      const { email, password, remember } = this.form.getRawValue();
      await this.auth.signIn(email, password, remember);
      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
      // Only follow internal paths, never an external URL.
      const target = returnUrl?.startsWith('/') && !returnUrl.startsWith('//') ? returnUrl : '/dashboard';
      await this.router.navigateByUrl(target);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Sign-in failed. Please try again.');
    } finally {
      this.submitting.set(false);
    }
  }

  protected fillDemo(): void {
    this.form.patchValue({ email: this.demo.email, password: this.demo.password });
    this.error.set(null);
  }
}
