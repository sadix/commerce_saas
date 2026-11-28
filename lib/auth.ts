// src/lib/auth.ts

import { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import GoogleProvider from 'next-auth/providers/google';
import { PrismaAdapter } from '@auth/prisma-adapter';
import { prisma } from './prisma';
import bcrypt from 'bcryptjs';
import EmailProvider from 'next-auth/providers/email';


export const authOptions: NextAuthOptions = {
  //adapter: PrismaAdapter(prisma) as any,
  adapter: PrismaAdapter(prisma),
  session: {
    strategy: 'jwt',
  },
  pages: {
    signIn: '/login',
  },
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error('Invalid credentials');
        }
        
        const user = await prisma.user.findUnique({
          where: { email: credentials.email },
        });

        if (!user || !user.password) {
          throw new Error('Invalid credentials');
        }



        const isValid = await bcrypt.compare(credentials.password, user.password);

        if (!isValid) {
          throw new Error('Invalid credentials');
        }

        if (!user.emailVerified) {
          throw new Error("Please verify your email address before logging in.");
          
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
        };
      },
    }),
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    }),
    EmailProvider({
      server: {
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT || '587'),
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASSWORD,
        },
      },
      from: process.env.SMTP_FROM,
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
      }
      return session;
    },
    
    async signIn({ user }: { user: { id: string } }) {
      const u = await prisma.user.findUnique({
        where: { id: user.id },
        select: { isSuspended: true },
      });
      return !u?.isSuspended;
    },

    /* async signIn({account,profile }){
      if(account?.provider == "google"){
        // Check if user exists in the database
        const existingUser = await prisma.user.findUnique({
          where: { email: profile?.email || '' },
        });
        // If user doesn't exist, create a new user
        if (!existingUser) {
          await prisma.user.create({
            data: {
              email: profile?.email || '',
              name: profile?.name || '',
              password: '', // No password since it's a Google account
            },
          });
        }
        

        return true;
      }
      return false;
    } */
  },
  events: {
    // Feeds the admin app's "Login activity" + "Last login" + "Logins (24h)".
    async signIn({ user }: { user: { id: string } }) {
      await prisma.$transaction([
        prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }),
        prisma.loginEvent.create({ data: { userId: user.id } }),
      ]);
    },
  },
};


