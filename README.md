[프로젝트명] 지갑 소유권 탈취 점검 (Solana Owner-Hijack Check)

> **피칭 영상 (3분)**: https://youtu.be/4TdwhETpfcE  
> **데모 영상 (사용 시나리오)**: https://youtu.be/LxTwDzGnIOw  
> **라이브 데모**: https://web3kendrick.github.io/solana-owner-check/?net=devnet&q=BVjf2xnRVvpLscmDPYbQbhstbFeEVJX3vvPTfsWjFV6e


## 한 줄 소개
피싱 서명 한 번으로 지갑이나 토큰 계정의 소유권이 공격자에게 넘어갔는지, 지갑 주소만 넣으면 공개 블록체인 기록으로 찾아 주는 솔라나 지갑 보안 점검 도구입니다.

## 문제
솔라나 피싱 가운데는 토큰을 바로 빼 가지 않고 토큰 계정의 소유자(SetAuthority AccountOwner)나 지갑 자체의 소유 프로그램(System Assign)을 공격자 쪽으로 바꾸는 수법이 있습니다. 지갑의 거래 미리보기에는 잔액 변화가 보이지 않아 서명한 사람이 피해를 늦게 알게 됩니다. 2025년 12월 SlowMist가 공개한 사례에서 한 피해자는 이 수법으로 300만 달러 이상을 잃었습니다. 서명 직전에 경고하는 지갑 기능과 출금 위임만 취소해 주는 도구는 있지만, 이미 서명한 뒤 소유권이 넘어갔는지 지갑 주소로 확인해 주는 공개 도구는 찾지 못했습니다.

## 해결
지갑 주소(또는 거래 서명)를 넣으면 브라우저가 솔라나 RPC를 직접 읽어 네 가지를 보여 줍니다.
1. 토큰 계정 소유자 변경 기록과 그 계정의 현재 소유자·잔액
2. 지갑 자체의 소유 프로그램 변경 기록과 지갑의 현재 상태
3. 지금 남아 있는 출금 위임(Approve)
4. 과거 출금 위임·논스 권한 이전 기록
키·서명·설치가 필요 없고, 실패한 거래 안의 지시는 실제로 실행되지 않았으므로 걸러 냅니다.

## 검증 결과
데브넷에서 피싱 서명을 직접 재현했습니다. "에어드랍 받기" 메모로 위장한 거래 하나에 출금 위임과 토큰 계정 소유자 변경을 숨기고, 이어서 지갑 자체를 다른 프로그램 소유로 바꿨습니다. 점검기는 이 지갑에서 소유자 변경 1건(지금도 공격자 소유, 시험 토큰 1,000개), 지갑 프로그램 변경 1건, 과거 출금 위임 1건을 모두 찾아냈습니다.
- 위장 거래: 4SvmxyDQCRYfevLDYK4oaykosUjdpion34EAWEBu1UqC45Sjwfk2BVt7B8bjYzjZkZMASVYJ34oPTLdqK9eC4ykW
- 지갑 Assign 거래: 22Knj9TyZpBXEGNCbLZLtT8UQ2bCAQYUeAM7Z1eui3Xf7h6ZZfjuH62SNRPLfVqW2F8C2p1Wfh1KFfWRmv3F2Kc9

## 다음 단계
- 지갑 주소를 등록해 두면 소유권 변경이 생기는 즉시 알림(텔레그램)
- 지갑 앱·거래소 입금 화면에 붙이는 점검 API
- 데브넷 재현 스크립트를 피싱 유형별 시험 묶음으로 확장

## 한계
공개 RPC 요청 제한 때문에 기본 최근 거래 150건을 검사합니다. 결과는 위험 신호이며 외부 감사는 받지 않았습니다.

## 링크
- 데모: https://web3kendrick.github.io/solana-owner-check/
- 시연 예시: https://web3kendrick.github.io/solana-owner-check/?net=devnet&q=BVjf2xnRVvpLscmDPYbQbhstbFeEVJX3vvPTfsWjFV6e
- GitHub: https://github.com/web3kendrick/solana-owner-check
- 영상: 이 폴더의 demo.mp4 (25초)

License: MIT
