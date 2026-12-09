import Header from "@/src/components/common/Header";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Linking, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function PrivacyPolicyScreen() {
  return (
    <SafeAreaView style={{ flex: 1 }} className="bg-white" edges={["top", "bottom"]}>
      <StatusBar style="dark" />
      <Header title="Privacy Policy" onBack={() => router.back()} />

      <ScrollView
        className="flex-1 px-5 pt-3"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <Text className="text-[#6B7280] text-[12px] font-semibold mb-6">
          Last Updated · December 7, 2026
        </Text>

        <SectionBlock num="01" title="Introduction & Data Controller">
          <Text className="text-[#4B5563] text-[13px] leading-[20px]">
            Wealthconomy is operated by Evlogia Global Solutions Limited ("Wealthconomy", "we", "us", or "our"). We are committed to protecting your personal data and respecting your privacy in accordance with the Nigeria Data Protection Act (NDPA 2023) and applicable mobile platform privacy requirements. This Privacy Policy explains what information we collect, how we use and share it, how we protect it, and the rights you have over your data when using the Wealthconomy mobile application and website.
          </Text>
        </SectionBlock>

        <SectionBlock num="02" title="Information We Collect">
          <Text className="text-[#4B5563] text-[13px] leading-[20px] mb-3">
            Depending on the features you use, we collect the following categories of information directly from you or automatically through your device:
          </Text>

          <SubSection title="1. Account & Profile Information">
            Full name, email address, phone number, username, profile photo, short bio, wealth preference, referral code, residential address, and Next of Kin details (full name, relationship, and phone number).
          </SubSection>

          <SubSection title="2. Identity Verification (KYC) & Government Identifiers">
            To comply with financial and Anti-Money Laundering (AML) regulations, we collect your date of birth, National Identification Number (NIN), Bank Verification Number (BVN), government-issued identification document images, and proof of residential address (such as utility bills).
          </SubSection>

          <SubSection title="3. Facial Verification & Biometric Information">
            During KYC verification, we collect a live facial photograph (selfie) to confirm liveness and match your identity against your government ID. If you choose to enable Face ID or Fingerprint unlock on your device, biometric authentication is handled exclusively by your device's operating system (iOS/Android) — Wealthconomy never accesses or stores your device biometric templates.
          </SubSection>

          <SubSection title="4. Financial & Transaction Data">
            Linked bank payout account details (bank name, account number, account name), payment card/mandate references processed via licensed payment partners, wallet balances, deposits, withdrawals, savings/investment portfolio records, and encrypted security credentials (passwords, app passcodes, and transaction PINs).
          </SubSection>

          <SubSection title="5. Customer Support & Communications">
            Messages, inquiries, and any images or documents you voluntarily attach when contacting our in-app customer support chat or email support.
          </SubSection>

          <SubSection title="6. Device, Notification & Technical Data">
            Device platform (iOS/Android), vendor device identifier, Firebase Cloud Messaging (FCM) push notification token, app version, and diagnostic/crash logs needed to maintain app stability and deliver transactional alerts.
          </SubSection>

          <SubSection title="7. Device Permissions">
            We only request device permissions when needed for specific features you initiate: Camera (to capture profile photos, ID documents, KYC selfies, or support attachments), Photo Library & Document Picker (to upload profile pictures, KYC documents, or support attachments), Face ID / Biometrics (optional app unlock), Push Notifications (transactional and account alerts), and Clipboard (only when you tap to paste a referral code). You may revoke permissions at any time in your device settings.
          </SubSection>
        </SectionBlock>

        <SectionBlock num="03" title="How We Use Your Information">
          <Text className="text-[#4B5563] text-[13px] leading-[20px] mb-2">
            We use your personal data strictly for legitimate business, operational, and legal purposes:
          </Text>
          <BulletPoint text="Create, authenticate, and manage your Wealthconomy account." />
          <BulletPoint text="Verify your identity (KYC) and satisfy Anti-Money Laundering (AML) and Know Your Customer regulatory obligations." />
          <BulletPoint text="Process wallet top-ups, savings plans, investments, and bank withdrawals through licensed financial partners." />
          <BulletPoint text="Detect, investigate, and prevent fraud, unauthorized access, and suspicious activity." />
          <BulletPoint text="Send essential transactional alerts, security notices, and service updates via push notification or email." />
          <BulletPoint text="Provide customer support, resolve disputes, and improve app reliability and user experience." />
          <Text className="text-[#155D5F] text-[12px] font-bold mt-2 leading-[18px]">
            We do not sell your personal data to third parties or share it with third-party data brokers for cross-app advertising.
          </Text>
        </SectionBlock>

        <SectionBlock num="04" title="Facial & Biometric Data Policy">
          <Text className="text-[#4B5563] text-[13px] leading-[20px] mb-2">
            Because identity verification involves facial capture, we handle facial data with strict transparency:
          </Text>
          <BulletPoint text="What is collected: A live facial photograph (selfie) captured during KYC verification." />
          <BulletPoint text="Purpose: Exclusively to verify your identity, confirm liveness, match against your government-issued ID, and prevent identity fraud." />
          <BulletPoint text="Third-party processing: Your facial image is transmitted securely via encrypted channels to our licensed identity verification partners (such as Dojah and authorized government identity registries) solely to complete KYC verification. It is never sold or used for advertising." />
          <BulletPoint text="Retention: Verification records and submitted KYC images are retained only for as long as necessary to verify your account and meet mandatory Nigerian financial and AML statutory retention requirements, after which they are securely deleted or anonymized." />
          <BulletPoint text="Device Face ID / Touch ID: Local biometric unlock stays entirely inside your device's secure enclave (Apple iOS / Google Android). Wealthconomy only receives a pass/fail confirmation from your device." />
        </SectionBlock>

        <SectionBlock num="05" title="How We Share Your Information">
          <Text className="text-[#4B5563] text-[13px] leading-[20px] mb-3">
            We only share your information with trusted third parties where required to deliver our services or comply with the law:
          </Text>

          <SubSection title="1. Identity & KYC Verification Partners">
            Licensed identity verification providers (such as Dojah) and authorized governmental identity registries to validate your NIN, BVN, government ID, and facial liveness.
          </SubSection>

          <SubSection title="2. Payment Processors & Licensed Partner Banks">
            Regulated financial institutions and payment processors (such as Paga and licensed partner banks) to custody funds, process deposits, manage mandates, and settle withdrawals.
          </SubSection>

          <SubSection title="3. Cloud & Notification Infrastructure">
            Secure cloud hosting providers and Google Firebase Cloud Messaging (FCM) strictly to host platform services and deliver push notifications to your device.
          </SubSection>

          <SubSection title="4. Legal & Regulatory Authorities">
            Regulators, law enforcement agencies, financial intelligence units (such as the CBN, NFIU, or NDPC), or courts where disclosure is required by applicable Nigerian law, regulation, or court order.
          </SubSection>
        </SectionBlock>

        <SectionBlock num="06" title="How We Protect Your Information">
          <Text className="text-[#4B5563] text-[13px] leading-[20px] mb-3">
            We employ multiple defensive layers to protect user information, funds, and transactions against unauthorized access, misuse, loss, or alteration:
          </Text>

          <SubSection title="1. Data Encryption">
            All communications between the Wealthconomy mobile app and our servers are protected using industry-standard TLS/HTTPS encryption in transit, and sensitive credentials and records are protected at rest.
          </SubSection>

          <SubSection title="2. Access Controls & Monitoring">
            Access to customer data is strictly restricted to authorized personnel on a least-privilege basis. Our infrastructure employs firewalls, continuous monitoring, fraud detection, and periodic security assessments.
          </SubSection>

          <SubSection title="3. User Security Responsibilities">
            Please keep your password, app passcode, transaction PIN, and OTP codes confidential, avoid sharing your device or credentials, and report suspected unauthorized access to us immediately. While we apply industry-standard safeguards, no internet transmission can be guaranteed 100% secure.
          </SubSection>
        </SectionBlock>

        <SectionBlock num="07" title="Data Retention & Account Deletion">
          <Text className="text-[#4B5563] text-[13px] leading-[20px] mb-2">
            We retain your personal data only for as long as your account is active or as required to fulfill our legal, financial, and regulatory obligations.
          </Text>
          <BulletPoint text="In-App Account Deletion: You can permanently delete your account at any time inside the app by going to Profile → Security Settings → Delete Account (after withdrawing all wallet funds and liquidating any active investments)." />
          <BulletPoint text="Email Deletion Request: You may also request account and data deletion outside the app by emailing support@wealthconomy.org from your registered email address." />
          <BulletPoint text="What Happens Upon Deletion: Your account access, login credentials, push notification tokens, and personal profile are deactivated and removed from active use. In compliance with Central Bank of Nigeria (CBN) and Anti-Money Laundering (AML/CFT) regulations, certain financial transaction ledgers and KYC verification audit records may be retained securely for the statutory retention period required by law before permanent disposal." />
        </SectionBlock>

        <SectionBlock num="08" title="Your Privacy Rights">
          <Text className="text-[#4B5563] text-[13px] leading-[20px] mb-2">
            Under the Nigeria Data Protection Act (NDPA 2023) and applicable privacy laws, you have the right to:
          </Text>
          <BulletPoint text="Request access to the personal data we hold about you." />
          <BulletPoint text="Request correction of inaccurate or incomplete personal information." />
          <BulletPoint text="Request deletion of your account and personal data, subject to statutory financial retention rules." />
          <BulletPoint text="Withdraw consent for optional features (such as push notifications, biometrics, or camera/photo permissions) at any time via in-app or device settings." />
          <BulletPoint text="Lodge a complaint with the Nigeria Data Protection Commission (NDPC) if you believe your data rights have been infringed." />
        </SectionBlock>

        <SectionBlock num="09" title="Children's Privacy">
          <Text className="text-[#4B5563] text-[13px] leading-[20px]">
            Wealthconomy is strictly intended for individuals aged 18 years and older. We do not knowingly collect, use, or store personal data from anyone under the age of 18. If we learn that we have inadvertently collected personal data from a minor, we will promptly delete it.
          </Text>
        </SectionBlock>

        <SectionBlock num="10" title="Updates to This Privacy Policy">
          <Text className="text-[#4B5563] text-[13px] leading-[20px]">
            We may update this Privacy Policy periodically to reflect changes in our app features, technology, or legal and regulatory requirements. Updated versions will be published in-app and on www.wealthconomy.org with an updated "Last Updated" date.
          </Text>
        </SectionBlock>

        <SectionBlock num="11" title="Contact Us">
          <Text className="text-[#4B5563] text-[13px] leading-[20px] mb-3">
            If you have questions about this Privacy Policy, wish to exercise your data rights, request account deletion, or report a security concern, please contact us:
          </Text>
          <View className="bg-gray-50 p-4 rounded-xl border border-gray-100">
            <Text className="text-[#1A1A1A] font-extrabold text-[13px] mb-2">
              Evlogia Global Solutions Limited (Wealthconomy)
            </Text>
            <View className="flex-row items-center mb-2">
              <Text className="text-[#1A1A1A] font-bold text-[13px] mr-1.5">
                Privacy & Support Email:
              </Text>
              <TouchableOpacity
                onPress={() => Linking.openURL("mailto:support@wealthconomy.org")}
                activeOpacity={0.7}
              >
                <Text className="text-[#155D5F] font-extrabold text-[13px]">
                  support@wealthconomy.org
                </Text>
              </TouchableOpacity>
            </View>
            <View className="flex-row items-center">
              <Text className="text-[#1A1A1A] font-bold text-[13px] mr-1.5">
                Official Website:
              </Text>
              <TouchableOpacity
                onPress={() => Linking.openURL("https://www.wealthconomy.org")}
                activeOpacity={0.7}
              >
                <Text className="text-[#155D5F] font-extrabold text-[13px]">
                  www.wealthconomy.org
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </SectionBlock>
      </ScrollView>
    </SafeAreaView>
  );
}

function SectionBlock({
  num,
  title,
  children,
}: {
  num: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View className="mb-6">
      <View className="flex-row items-center mb-2">
        <View className="bg-[#E6F4F4] px-2.5 py-1 rounded-lg mr-2.5">
          <Text className="text-[#155D5F] font-bold text-[12px]">{num}</Text>
        </View>
        <Text className="text-[#1A1A1A] font-extrabold text-[16px] flex-1">
          {title}
        </Text>
      </View>
      <View className="pl-1">{children}</View>
    </View>
  );
}

function BulletPoint({ text }: { text: string }) {
  return (
    <View className="flex-row items-start mb-2 pr-2">
      <Text className="text-[#155D5F] font-bold text-[14px] mr-2">•</Text>
      <Text className="text-[#4B5563] text-[13px] leading-[19px] flex-1">
        {text}
      </Text>
    </View>
  );
}

function SubSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View className="mb-3 bg-gray-50 p-3.5 rounded-xl border border-gray-100">
      <Text className="text-[#1A1A1A] font-bold text-[13px] mb-1">
        {title}
      </Text>
      <Text className="text-[#4B5563] text-[12px] leading-[18px]">
        {children}
      </Text>
    </View>
  );
}
