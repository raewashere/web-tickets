import { Component, OnInit, ViewChild, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { LoginComponent } from '../login/login.component';

@Component({
  selector: 'store-register',
  standalone: true,
  imports: [LoginComponent],
  template: `<store-login></store-login>`,
})
export class RegisterComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);

  @ViewChild(LoginComponent, { static: true })
  private loginComponent?: LoginComponent;

  ngOnInit(): void {
    const email = this.route.snapshot.queryParamMap.get('email')?.trim();
    if (email && this.loginComponent && !this.loginComponent.email) {
      this.loginComponent.email = email;
    }
  }
}
