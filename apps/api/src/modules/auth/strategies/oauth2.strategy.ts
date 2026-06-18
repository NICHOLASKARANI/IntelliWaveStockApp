import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy as GoogleStrategy, VerifyCallback } from 'passport-google-oauth20';
import { Strategy as MicrosoftStrategy } from 'passport-microsoft';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class GoogleOAuthStrategy extends PassportStrategy(GoogleStrategy, 'google') {
  constructor(private readonly configService: ConfigService) {
    super({
      clientID: configService.get<string>('OAUTH_GOOGLE_CLIENT_ID', ''),
      clientSecret: configService.get<string>('OAUTH_GOOGLE_CLIENT_SECRET', ''),
      callbackURL: configService.get<string>('OAUTH_GOOGLE_CALLBACK_URL', ''),
      scope: ['email', 'profile'],
    });
  }

  async validate(
    accessToken: string,
    refreshToken: string,
    profile: any,
    done: VerifyCallback,
  ): Promise<any> {
    const { name, emails, photos } = profile;

    const user = {
      email: emails?.[0]?.value,
      firstName: name?.givenName,
      lastName: name?.familyName,
      picture: photos?.[0]?.value,
      accessToken,
      refreshToken,
      provider: 'google',
    };

    done(null, user);
  }
}

@Injectable()
export class MicrosoftOAuthStrategy extends PassportStrategy(MicrosoftStrategy, 'microsoft') {
  constructor(private readonly configService: ConfigService) {
    super({
      clientID: configService.get<string>('OAUTH_MICROSOFT_CLIENT_ID', ''),
      clientSecret: configService.get<string>('OAUTH_MICROSOFT_CLIENT_SECRET', ''),
      callbackURL: configService.get<string>('OAUTH_MICROSOFT_CALLBACK_URL', ''),
      scope: ['user.read'],
    });
  }

  async validate(
    accessToken: string,
    refreshToken: string,
    profile: any,
    done: VerifyCallback,
  ): Promise<any> {
    const { name, emails, photos } = profile;

    const user = {
      email: emails?.[0]?.value || profile._json?.mail || profile._json?.userPrincipalName,
      firstName: name?.givenName,
      lastName: name?.familyName,
      picture: photos?.[0]?.value,
      accessToken,
      refreshToken,
      provider: 'microsoft',
    };

    done(null, user);
  }
}