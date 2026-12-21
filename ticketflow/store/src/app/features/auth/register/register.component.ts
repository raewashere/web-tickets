import { Component, OnInit, inject, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { LoginComponent } from '../login/login.component';

@Component({
  selector: 'store-register',
  standalone: true,
  imports: [LoginComponent],
  template: `<store-login />`,
})
export class RegisterComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);

  private readonly loginComponent = viewChild(LoginComponent);

  ngOnInit(): void {
    const email = this.route.snapshot.queryParamMap.get('email')?.trim();
    const loginComponent = this.loginComponent();
    if (email && loginComponent && !loginComponent.email) {
      loginComponent.email = email;
    }
  }
}
