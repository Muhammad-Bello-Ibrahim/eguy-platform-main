import { NextRequest, NextResponse } from 'next/server';
import { Database } from '@/lib/database';
import { getSession } from '@/lib/auth';
import { getSessionUserId } from '@/lib/webauthn-server';

export async function POST(request: NextRequest) {
    try {
        const userId = getSessionUserId(await getSession(request));
        if (!userId) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            );
        }

        const { enabled } = await request.json();

        if (typeof enabled !== 'boolean') {
            return NextResponse.json(
                { error: 'Invalid enabled value' },
                { status: 400 }
            );
        }

        await Database.toggleBiometric(userId, enabled);

        return NextResponse.json({
            success: true,
            biometricEnabled: enabled,
        });
    } catch (error) {
        console.error('Error toggling biometric:', error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Failed to toggle biometric' },
            { status: error instanceof Error && error.message.includes('Enroll a biometric') ? 400 : 500 }
        );
    }
}

export async function GET(request: NextRequest) {
    try {
        const userId = getSessionUserId(await getSession(request));
        if (!userId) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            );
        }

        const user = await Database.findUserById(userId);
        if (!user) {
            return NextResponse.json(
                { error: 'User not found' },
                { status: 404 }
            );
        }

        return NextResponse.json({
            biometricEnabled: user.biometricEnabled || false,
            credentialCount: user.biometricCredentials?.length || 0,
        });
    } catch (error) {
        console.error('Error getting biometric status:', error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Failed to get biometric status' },
            { status: 500 }
        );
    }
}
