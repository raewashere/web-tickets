import { Component } from '@angular/core';
import { LoginComponent } from '../login/login.component';

@Component({
  selector: 'store-register',
  standalone: true,
  imports: [LoginComponent],
  template: `<store-login></store-login>`,
})
export class RegisterComponent {}
